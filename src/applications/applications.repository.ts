import { Injectable } from '@nestjs/common';
import { PrismaService } from '../db/prisma.service';
import { CreateApplicationDto } from './dto/create-application.dto';
import { UpdateApplicationDto } from './dto/update-application.dto';
import {
  ApplicationStatus,
  PartnerApplicationStatus,
  Prisma,
} from '@prisma/client';
import { resolveIntakeId } from '../admissions/status';
import {
  ChosenService,
  ServiceSource,
} from '../agency-services/service-choice';

/** `null` clears it, `undefined` leaves it as it is. */
const serviceColumn = (service: ChosenService | null | undefined) =>
  service === undefined
    ? undefined
    : service === null
      ? Prisma.DbNull
      : (service as unknown as Prisma.InputJsonObject);

@Injectable()
export class ApplicationsRepository {
  constructor(private prisma: PrismaService) {}

  /** What a student can choose from when applying to the university. */
  async serviceSource(universityId: string): Promise<ServiceSource | null> {
    return this.prisma.university.findUnique({
      where: { id: universityId },
      select: {
        freeApply: true,
        agencyService: { select: { id: true, tariffs: true } },
      },
    });
  }

  async create(
    profileId: string,
    createApplicationDto: CreateApplicationDto,
    service: ChosenService | null,
  ) {
    // A new application is a draft until an edu-crm administrator approves it,
    // so the status and submission date a caller sends are ignored. The other
    // date fields are now in Profile.
    const {
      applicationStatus: _applicationStatus,
      submittedAt: _submittedAt,
      preferredUniversity,
      preferredProgram,
      intakeId,
      service: _choice,
      ...restData
    } = createApplicationDto;

    return this.prisma.application.create({
      data: {
        ...restData,
        service: serviceColumn(service),
        intakeId: await resolveIntakeId(
          this.prisma,
          preferredProgram,
          restData.intakeSeason,
          restData.intakeYear,
          intakeId,
        ),
        profile: { connect: { id: profileId } },
        university: { connect: { id: preferredUniversity } },
        program: { connect: { id: preferredProgram } },
      },
      include: {
        profile: false,
        university: {
          include: {
            country: true,
          },
        },
        program: true,
      },
    });
  }

  async findAll(options?: {
    skip?: number;
    take?: number;
    orderBy?: Record<string, 'asc' | 'desc'>;
    where?: any;
    includeProfile?: boolean;
  }) {
    const {
      skip,
      take,
      orderBy,
      where,
      includeProfile = false,
    } = options || {};

    return this.prisma.application.findMany({
      skip,
      take,
      orderBy,
      where,
      include: {
        profile: includeProfile,
      },
    });
  }

  async count(where?: any) {
    return this.prisma.application.count({ where });
  }

  async findById(id: string, includeProfile = false) {
    return this.prisma.application.findUnique({
      where: { id },
      include: {
        profile: true,
        program: true,
        university: {
          include: {
            country: true,
          },
        },
      },
    });
  }

  async findByProfileId(profileId: string) {
    return this.prisma.application.findMany({
      where: { profileId },
      include: {
        profile: true,
        university: {
          include: {
            country: true,
          },
        },
        program: true,
      },
    });
  }

  async update(
    id: string,
    updateApplicationDto: UpdateApplicationDto,
    service?: ChosenService | null,
  ) {
    // Only handle submittedAt date conversion, other date fields are now in Profile
    const { submittedAt, service: _choice, ...restData } = updateApplicationDto;

    // Build the update data
    const data = {
      ...restData,
      service: serviceColumn(service),
      ...(submittedAt && { submittedAt: new Date(submittedAt) }),
    };

    // If status is being changed to SUBMITTED, set submittedAt if not provided
    if (
      data.applicationStatus === ApplicationStatus.SUBMITTED &&
      !data.submittedAt
    ) {
      data.submittedAt = new Date();
    }

    return this.prisma.application.update({
      where: { id },
      data,
      include: {
        profile: true,
        university: {
          include: {
            country: true,
          },
        },
        program: true,
      },
    });
  }

  async updateStatus(
    id: string,
    status: PartnerApplicationStatus,
    rejectionReason?: string,
  ) {
    return this.prisma.application.update({
      where: { id },
      data: { status, ...(rejectionReason && { rejectionReason }) },
      include: {
        profile: true,
        university: {
          include: {
            country: true,
          },
        },
        program: true,
      },
    });
  }

  async remove(id: string) {
    return this.prisma.application.delete({
      where: { id },
    });
  }
}
