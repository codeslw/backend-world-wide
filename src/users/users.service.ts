import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { toE164 } from '../catalog-events/catalog-snapshots';
import { Role } from '../common/enum/roles.enum';
import { CreateUserDto } from './dto/create-user.dto';
import { CreateAdminUserDto } from './dto/create-admin-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { PrismaService } from '../db/prisma.service';
import * as bcrypt from 'bcryptjs';
import { PaginationDto } from '../common/dto/pagination.dto';
import { FilterService } from '../common/filters/filter.service';
import {
  FilterOptions,
  PaginationOptions,
} from '../common/filters/filter.interface';
import { ProfilesService } from '../profiles/profiles.service';
import { AvatarsService } from '../avatars/avatars.service';
import { forgetVisitors } from '../visitors/forget';
import {
  EntityNotFoundException,
  ConflictException,
} from '../common/exceptions/app.exceptions';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private prisma: PrismaService,
    private filterService: FilterService,
    private profilesService: ProfilesService,
    private avatars: AvatarsService,
  ) {}

  async create(createUserDto: CreateUserDto) {
    try {
      this.logger.verbose(`Creating user: ${createUserDto.email}`);

      // Check if user already exists
      const existingUser = await this.prisma.user.findUnique({
        where: { email: createUserDto.email },
      });

      if (existingUser) {
        throw new ConflictException(
          `Email ${createUserDto.email} is already in use`,
        );
      }

      const hashedPassword = await bcrypt.hash(createUserDto.password, 10);

      // Extract profile data if present
      const { profile, ...userData } = createUserDto;

      const user = await this.prisma.user.create({
        data: {
          ...userData,
          password: hashedPassword,
        },
        select: {
          id: true,
          email: true,
          role: true,
          createdAt: true,
          updatedAt: true,
        },
      });
      this.logger.log(`User created: ${user.id} (${user.email})`);

      // Create profile only if provided for ADMIN users, otherwise use defaults
      if (profile) {
        await this.profilesService.create(user.id, profile);
        this.logger.verbose(`Profile created for user ${user.id}`);
      } else if (userData.role !== 'ADMIN') {
        // For non-admin users, create default profile if none provided
        const defaultProfileData = { firstName: 'User', lastName: 'Profile' };
        await this.profilesService.create(user.id, defaultProfileData);
        this.logger.verbose(`Default profile created for user ${user.id}`);
      } else {
        this.logger.verbose(
          `Skipping profile creation for ADMIN user ${user.id}`,
        );
      }

      return user;
    } catch (error) {
      // If it's already our custom exception, just rethrow it
      if (error instanceof ConflictException) {
        throw error;
      }
      this.logger.error(
        `Failed to create user: ${createUserDto.email}`,
        error instanceof Error ? error.stack : String(error),
      );
      throw error;
    }
  }

  async createMany(createUserDto: CreateUserDto[]) {
    const maxRetries = 3;
    let attempt = 0;

    while (attempt < maxRetries) {
      try {
        // Check if any users already exist
        const existingUsers = await this.prisma.user.findMany({
          where: { email: { in: createUserDto.map((user) => user.email) } },
        });

        if (existingUsers.length > 0) {
          const duplicateEmails = existingUsers
            .map((user) => user.email)
            .join(', ');
          throw new ConflictException(
            `Some emails are already in use: ${duplicateEmails}`,
          );
        }

        // Hash passwords
        const hashedPasswords = await Promise.all(
          createUserDto.map(async (user) => {
            return await bcrypt.hash(user.password, 10);
          }),
        );

        // Separate profile data from user data
        const userData = createUserDto.map((user, index) => {
          // Extract profile data for later use but don't store it in a variable
          const { profile: _, ...userOnly } = user;

          return {
            ...userOnly,
            password: hashedPasswords[index],
          };
        });

        // Create users without profiles
        const users = await this.prisma.user.createMany({
          data: userData,
        });

        // Get created users to get their IDs
        const createdUsers = await this.prisma.user.findMany({
          where: { email: { in: createUserDto.map((user) => user.email) } },
          select: {
            id: true,
            email: true,
            role: true,
            createdAt: true,
            updatedAt: true,
          },
        });

        // Create profiles for each user
        for (let i = 0; i < createUserDto.length; i++) {
          const user = createdUsers.find(
            (u) => u.email === createUserDto[i].email,
          );
          const profile = createUserDto[i].profile;

          if (user) {
            if (profile) {
              await this.profilesService.create(user.id, profile);
            } else if (createUserDto[i].role !== 'ADMIN') {
              // For non-admin users, create default profile if none provided
              const defaultProfileData = {
                firstName: 'User',
                lastName: 'Profile',
              };
              await this.profilesService.create(user.id, defaultProfileData);
            }
          }
        }

        this.logger.log(`Bulk created ${users.count} users`);
        return { count: users.count, users: createdUsers };
      } catch (error) {
        attempt++;
        // If it's already our custom exception, just rethrow it
        if (error instanceof ConflictException) {
          throw error;
        }

        // Check if it's a connection error
        if (
          error.message?.includes('Server has closed the connection') &&
          attempt < maxRetries
        ) {
          this.logger.warn(
            `Retrying after connection error (attempt ${attempt}/${maxRetries})...`,
          );

          // Wait before retrying (exponential backoff)
          await new Promise((resolve) =>
            setTimeout(resolve, Math.pow(2, attempt) * 1000),
          );

          // Try to reconnect
          try {
            await this.prisma.$disconnect();
            await this.prisma.$connect();
            this.logger.log('Reconnected to database');
          } catch (reconnectError) {
            this.logger.error(
              'Failed to reconnect to database',
              reconnectError instanceof Error
                ? reconnectError.stack
                : String(reconnectError),
            );
          }

          continue; // Retry the operation
        }

        this.logger.error(
          `Bulk user creation failed on attempt ${attempt}: ${error instanceof Error ? error.message : String(error)}`,
          error instanceof Error ? error.stack : undefined,
        );
        throw error;
      }
    }
  }

  async createAsAdmin(createAdminUserDto: CreateAdminUserDto) {
    try {
      this.logger.verbose(`Creating admin user: ${createAdminUserDto.email}`);

      const existingUser = await this.prisma.user.findUnique({
        where: { email: createAdminUserDto.email },
      });

      if (existingUser) {
        throw new ConflictException(
          `Email ${createAdminUserDto.email} is already in use`,
        );
      }

      // Partners sign in to edu-crm with a code sent to their Telegram, so
      // they need a phone number we can match to the bot.
      const isPartner = createAdminUserDto.role === Role.PARTNER;
      const partnerPhone = toE164(createAdminUserDto.profile?.phoneNumber);
      if (isPartner && !partnerPhone) {
        throw new BadRequestException(
          'Partners need a phone number in international format, e.g. +998901234567',
        );
      }

      const hashedPassword = await bcrypt.hash(createAdminUserDto.password, 10);

      // Extract profile data if present
      const { profile: rawProfile, ...userData } = createAdminUserDto;
      const profile =
        rawProfile && partnerPhone
          ? { ...rawProfile, phoneNumber: partnerPhone }
          : rawProfile;

      const user = await this.prisma.user.create({
        data: {
          ...userData,
          password: hashedPassword,
        },
        select: {
          id: true,
          email: true,
          role: true,
          createdAt: true,
          updatedAt: true,
        },
      });
      this.logger.log(`Admin user created: ${user.id} (${user.email})`);

      // Create profile only if provided
      if (profile) {
        await this.profilesService.create(user.id, profile);
        this.logger.verbose(`Profile created for admin user ${user.id}`);
      } else {
        this.logger.verbose(
          `No profile data provided for admin user ${user.id}, skipping profile creation`,
        );
      }

      // The organization normally appears at the owner's first login; create
      // it now so edu-crm can place the account right away.
      if (isPartner) {
        await this.prisma.partnerOrganization.create({
          data: { ownerId: user.id },
        });
      }

      return user;
    } catch (error) {
      // If it's already our custom exception, just rethrow it
      if (error instanceof ConflictException) {
        throw error;
      }
      this.logger.error(
        `Failed to create admin user: ${createAdminUserDto.email}`,
        error instanceof Error ? error.stack : String(error),
      );
      throw error;
    }
  }

  async createManyAsAdmin(createAdminUserDto: CreateAdminUserDto[]) {
    try {
      // Check if any users already exist
      const existingUsers = await this.prisma.user.findMany({
        where: { email: { in: createAdminUserDto.map((user) => user.email) } },
      });

      if (existingUsers.length > 0) {
        const duplicateEmails = existingUsers
          .map((user) => user.email)
          .join(', ');
        throw new ConflictException(
          `Some emails are already in use: ${duplicateEmails}`,
        );
      }

      // Hash passwords
      const hashedPasswords = await Promise.all(
        createAdminUserDto.map(async (user) => {
          return await bcrypt.hash(user.password, 10);
        }),
      );

      // Separate profile data from user data
      const userData = createAdminUserDto.map((user, index) => {
        // Extract profile data for later use but don't store it in a variable
        const { profile: _, ...userOnly } = user;

        return {
          ...userOnly,
          password: hashedPasswords[index],
        };
      });

      // Create users without profiles
      const users = await this.prisma.user.createMany({
        data: userData,
      });

      // Get created users to get their IDs
      const createdUsers = await this.prisma.user.findMany({
        where: { email: { in: createAdminUserDto.map((user) => user.email) } },
        select: {
          id: true,
          email: true,
          role: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      // Create profiles for each user only if profile data is provided
      for (let i = 0; i < createAdminUserDto.length; i++) {
        const user = createdUsers.find(
          (u) => u.email === createAdminUserDto[i].email,
        );
        const profileData = createAdminUserDto[i].profile;

        if (user && profileData) {
          await this.profilesService.create(user.id, profileData);
        }
      }

      return { count: users.count, users: createdUsers };
    } catch (error) {
      // If it's already our custom exception, just rethrow it
      if (error instanceof ConflictException) {
        throw error;
      }
      // Otherwise let the global exception filter handle it
      throw error;
    }
  }

  async findByEmail(email: string) {
    try {
      return this.prisma.user.findUnique({
        where: { email },
      });
    } catch (error) {
      // Let the global exception filter handle database errors
      throw error;
    }
  }

  async findAll(paginationDto?: PaginationDto) {
    try {
      // Define filter options
      const filterOptions = {
        filters: [
          { field: 'role', queryParam: 'role' },
          {
            field: 'createdAt',
            queryParam: 'createdAfter',
            operator: 'gte',
            transform: (value) => new Date(value),
          },
          {
            field: 'createdAt',
            queryParam: 'createdBefore',
            operator: 'lte',
            transform: (value) => new Date(value),
          },
        ],
        searchFields: ['email'],
        searchMode: 'contains',
        caseSensitive: false,
      };

      // Build filter query
      const where = this.filterService.buildFilterQuery(
        paginationDto || {},
        filterOptions as FilterOptions,
      );

      // Define pagination options
      const paginationOptions = {
        defaultLimit: 10,
        maxLimit: 300,
        defaultSortField: 'createdAt',
        defaultSortDirection: 'desc',
      };

      // applyPagination has no `select`, and without one Prisma returns every
      // column, the password hash included.
      const safeUsers = {
        count: (args) => this.prisma.user.count(args),
        findMany: ({ include: _, ...args }) =>
          this.prisma.user.findMany({
            ...args,
            select: {
              id: true,
              email: true,
              role: true,
              avatarUrl: true,
              createdAt: true,
              updatedAt: true,
            },
          }),
      };

      // Apply pagination and get results
      return this.filterService.applyPagination(
        safeUsers,
        where,
        paginationDto,
        null,
        undefined,
        paginationOptions as PaginationOptions,
      );
    } catch (error) {
      // Let the global exception filter handle database errors
      throw error;
    }
  }

  async findOne(id: string) {
    try {
      const user = await this.prisma.user.findUnique({
        where: { id },
        select: {
          id: true,
          email: true,
          role: true,
          avatarUrl: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      if (!user) {
        throw new EntityNotFoundException('User', id);
      }

      return user;
    } catch (error) {
      // If it's already our custom exception, just rethrow it
      if (error instanceof EntityNotFoundException) {
        throw error;
      }
      // Otherwise let the global exception filter handle it
      throw error;
    }
  }

  async update(id: string, updateUserDto: UpdateUserDto) {
    try {
      // First check if user exists
      const existingUser = await this.prisma.user.findUnique({
        where: { id },
      });

      if (!existingUser) {
        throw new EntityNotFoundException('User', id);
      }

      // If password is being updated, hash it
      if (updateUserDto.password) {
        updateUserDto.password = await bcrypt.hash(updateUserDto.password, 10);
      }

      // Extract profile data if present
      const { profile, ...userData } = updateUserDto;

      const user = await this.prisma.user.update({
        where: { id },
        data: userData,
        select: {
          id: true,
          email: true,
          role: true,
          avatarUrl: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      // Update profile if profile data is provided
      if (profile) {
        const existingProfile = await this.prisma.profile.findUnique({
          where: { userId: id },
        });

        if (existingProfile) {
          await this.profilesService.update(existingProfile.id, profile);
        } else {
          // Create profile with provided data or defaults
          const createProfileDto = {
            firstName: profile.firstName || 'User',
            lastName: profile.lastName || 'Profile',
            ...profile,
          };
          await this.profilesService.create(id, createProfileDto);
        }
      }

      return user;
    } catch (error) {
      // If it's already our custom exception, just rethrow it
      if (error instanceof EntityNotFoundException) {
        throw error;
      }
      // Otherwise let the global exception filter handle it
      throw error;
    }
  }

  async remove(id: string) {
    try {
      // First check if user exists
      const existingUser = await this.prisma.user.findUnique({
        where: { id },
      });

      if (!existingUser) {
        throw new EntityNotFoundException('User', id);
      }

      // A partner owns an organization (created together with the account).
      // It can go with its owner, unless other people still belong to it.
      // Photos go with the account and, for a partner, its students.
      const students = await this.prisma.partnerStudent.findMany({
        where: { partnerId: id, photoUrl: { not: null } },
        select: { photoUrl: true },
      });
      const removed = await this.prisma.$transaction(async (tx) => {
        const org = await tx.partnerOrganization.findUnique({
          where: { ownerId: id },
          select: { id: true, _count: { select: { members: true } } },
        });
        if (org) {
          if (org._count.members > 0) {
            throw new ConflictException(
              `This partner owns an organization with ${org._count.members} member(s). Remove the members first.`,
            );
          }
          await tx.partnerOrganization.delete({ where: { id: org.id } });
        }

        // Chats, sent messages and applications don't cascade in the database,
        // so they are removed here or the user delete fails on a foreign key.
        // The account's own chats go with their messages.
        await tx.chat.deleteMany({ where: { clientId: id } });
        if (existingUser.role === Role.CLIENT) {
          await tx.message.deleteMany({ where: { senderId: id } });
          await tx.application.deleteMany({
            where: { profile: { userId: id } },
          });
        } else if (await tx.message.count({ where: { senderId: id } })) {
          // Staff and partners write in other people's chats; keep that history.
          throw new ConflictException(
            'This user has sent messages in other chats and cannot be deleted.',
          );
        }

        // What their browsers did and answered goes with the account.
        await forgetVisitors(tx, { userId: id });

        return tx.user.delete({
          where: { id },
          select: {
            id: true,
            email: true,
            role: true,
          },
        });
      });
      for (const url of [
        existingUser.avatarUrl,
        ...students.map((student) => student.photoUrl),
      ]) {
        await this.avatars.discard(url);
      }
      return removed;
    } catch (error) {
      // If it's already our custom exception, just rethrow it
      if (
        error instanceof EntityNotFoundException ||
        error instanceof ConflictException
      ) {
        throw error;
      }
      // Otherwise let the global exception filter handle it
      throw error;
    }
  }
}
