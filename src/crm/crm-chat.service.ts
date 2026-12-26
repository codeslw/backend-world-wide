import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ChatStatus, Prisma, Role } from '@prisma/client';
import { ChatService } from '../chat/chat.service';
import { PrismaService } from '../db/prisma.service';
import { FilesService } from '../files/files.service';
import { PartnerOrganizationsService } from '../partner-organizations/partner-organizations.service';
import { CrmSendChatMessageDto } from './dto/crm-chat.dto';

/** The latest messages of a conversation that edu-crm shows. */
const MESSAGES = 200;

type Kind = 'partner' | 'client';

interface Applicant {
  kind: Kind;
  id: string;
  /** The conversations that are this applicant's. */
  chats: Prisma.ChatWhereInput;
}

const PERSON = {
  email: true,
  role: true,
  profile: { select: { firstName: true, lastName: true } },
} satisfies Prisma.UserSelect;

type Person = Prisma.UserGetPayload<{ select: typeof PERSON }>;

const nameOf = (user: Person) =>
  [user.profile?.firstName, user.profile?.lastName]
    .filter(Boolean)
    .join(' ')
    .trim() || user.email;

/** Written by the applicant's side and not yet read by the team. */
const UNREAD = {
  readByAdmin: false,
  sender: { role: { not: Role.ADMIN } },
} satisfies Prisma.MessageWhereInput;

/**
 * The website's chats as edu-crm shows them on an applicant: the same rows the
 * student, the partner and the admin panel read, so there is one copy of each
 * message.
 */
@Injectable()
export class CrmChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chats: ChatService,
    private readonly files: FilesService,
    private readonly orgs: PartnerOrganizationsService,
  ) {}

  /**
   * A client's conversations are the ones their account opened. A partner
   * student has no account: theirs are the agency's chats about their
   * applications. A chat someone else attached to an application (possible
   * before ownership was checked) is neither.
   */
  private async applicant(kind: Kind, id: string): Promise<Applicant> {
    if (kind === 'client') {
      const user = await this.prisma.user.count({
        where: { id, role: Role.CLIENT },
      });
      if (!user) throw new NotFoundException('Applicant not found');
      return {
        kind,
        id,
        chats: {
          clientId: id,
          partnerApplicationId: null,
          OR: [
            { applicationId: null },
            { application: { profile: { userId: id } } },
          ],
        },
      };
    }
    const student = await this.prisma.partnerStudent.findUnique({
      where: { id },
      select: { partnerId: true },
    });
    if (!student) throw new NotFoundException('Applicant not found');
    const orgId = await this.orgs.findOrgIdForUser(student.partnerId);
    const agency = orgId
      ? await this.orgs.getOrgUserIds(orgId)
      : [student.partnerId];
    return {
      kind,
      id,
      chats: {
        clientId: { in: agency },
        partnerApplication: { partnerStudentId: id },
      },
    };
  }

  async threads(kind: Kind, id: string) {
    const applicant = await this.applicant(kind, id);
    const chats = await this.prisma.chat.findMany({
      where: applicant.chats,
      include: {
        client: { select: PERSON },
        messages: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    const unread = await this.prisma.message.groupBy({
      by: ['chatId'],
      where: { chatId: { in: chats.map((chat) => chat.id) }, ...UNREAD },
      _count: { _all: true },
    });
    const unreadIn = new Map(unread.map((u) => [u.chatId, u._count._all]));

    return chats
      .map((chat) => {
        const last = chat.messages[0];
        return {
          id: chat.id,
          applicationId: chat.partnerApplicationId ?? chat.applicationId,
          openedBy: nameOf(chat.client),
          status: chat.status,
          unread: unreadIn.get(chat.id) ?? 0,
          lastMessageAt: last?.createdAt ?? null,
          activeAt: last?.createdAt ?? chat.createdAt,
        };
      })
      .sort((a, b) => b.activeAt.getTime() - a.activeAt.getTime())
      .map(({ activeAt: _, ...thread }) => thread);
  }

  /** Oldest first. Fetching them is reading them. */
  async messages(kind: Kind, id: string, chatId: string) {
    const applicant = await this.applicant(kind, id);
    await this.chatOf(applicant, chatId);
    const messages = await this.prisma.message.findMany({
      where: { chatId },
      orderBy: { createdAt: 'desc' },
      take: MESSAGES,
      include: { sender: { select: PERSON } },
    });
    const unread = messages
      .filter((m) => !m.readByAdmin && m.sender.role !== Role.ADMIN)
      .map((m) => m.id);
    await this.chats.markMessagesAsRead(chatId, unread, Role.ADMIN);
    return messages.reverse().map((m) => this.toMessage(m));
  }

  /**
   * Writes as `actorId`, an admin here: the student receives it live and the
   * admin panel shows it like any admin's reply.
   */
  async send(
    kind: Kind,
    id: string,
    actorId: string,
    dto: CrmSendChatMessageDto,
  ) {
    const applicant = await this.applicant(kind, id);
    const chatId = dto.chatId
      ? (await this.chatOf(applicant, dto.chatId)).id
      : await this.findOrStart(applicant, actorId, dto.applicationId);
    const chat = await this.chatOf(applicant, chatId);
    if (chat.status === ChatStatus.CLOSED) {
      throw new BadRequestException('This chat is closed');
    }
    const sent = await this.chats.createMessage(actorId, Role.ADMIN, {
      chatId,
      text: dto.text,
    });
    const message = await this.prisma.message.findUniqueOrThrow({
      where: { id: sent.id },
      include: { sender: { select: PERSON } },
    });
    return { chatId, message: this.toMessage(message) };
  }

  private async chatOf(applicant: Applicant, chatId: string) {
    const chat = await this.prisma.chat.findFirst({
      where: { AND: [applicant.chats, { id: chatId }] },
      select: { id: true, status: true },
    });
    if (!chat) throw new NotFoundException('Chat not found');
    return chat;
  }

  /**
   * The conversation about `applicationId`, or a client's general one; started
   * in the name of the person who will read it when there is none.
   */
  private async findOrStart(
    applicant: Applicant,
    actorId: string,
    applicationId?: string,
  ): Promise<string> {
    let clientId = applicant.id;
    let about: Pick<
      Prisma.ChatUncheckedCreateInput,
      'applicationId' | 'partnerApplicationId'
    > = {};
    let scope: Prisma.ChatWhereInput = {
      applicationId: null,
      partnerApplicationId: null,
    };

    if (applicant.kind === 'partner') {
      // The student has no account, so the chat is with whoever filed for them.
      const application = await this.prisma.partnerApplication.findFirst({
        where: {
          partnerStudentId: applicant.id,
          ...(applicationId && { id: applicationId }),
        },
        orderBy: { createdAt: 'desc' },
        select: { id: true, partnerId: true },
      });
      if (!application) {
        if (applicationId) {
          throw new NotFoundException('Application not found');
        }
        throw new BadRequestException(
          'This student has no application on the website to write about',
        );
      }
      clientId = application.partnerId;
      about = { partnerApplicationId: application.id };
      scope = { partnerApplicationId: application.id };
    } else if (applicationId) {
      const own = await this.prisma.application.count({
        where: { id: applicationId, profile: { userId: applicant.id } },
      });
      if (!own) throw new NotFoundException('Application not found');
      about = { applicationId };
      scope = { applicationId };
    }

    const existing = await this.prisma.chat.findFirst({
      where: { AND: [applicant.chats, scope] },
      orderBy: { updatedAt: 'desc' },
      select: { id: true },
    });
    if (existing) return existing.id;
    const chat = await this.prisma.chat.create({
      data: {
        clientId,
        adminId: actorId,
        status: ChatStatus.ACTIVE,
        ...about,
      },
      select: { id: true },
    });
    return chat.id;
  }

  private toMessage(
    message: Prisma.MessageGetPayload<{
      include: { sender: { select: typeof PERSON } };
    }>,
  ) {
    return {
      id: message.id,
      text: message.text,
      fileUrl: this.files.toPublicUrl(message.fileUrl),
      fromTeam: message.sender.role === Role.ADMIN,
      senderName: nameOf(message.sender),
      createdAt: message.createdAt,
      editedAt: message.editedAt,
      readByStudent: message.readByClient,
    };
  }
}
