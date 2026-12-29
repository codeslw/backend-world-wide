import { Injectable } from '@nestjs/common';
import {
  ApplicationRequirementStatus as Status,
  PartnerApplicationStatus,
  Prisma,
  Role,
} from '@prisma/client';
import { ApplicationRef } from '../admissions/load-checklist';
import {
  ApplicationDocumentsService,
  Requester,
} from '../application-documents/application-documents.service';
import {
  ConflictException,
  EntityNotFoundException,
  InvalidDataException,
} from '../common/exceptions/app.exceptions';
import { CRM_ORGANIZATION_ID } from '../crm-events/crm-students.applier';
import { PrismaService } from '../db/prisma.service';
import { FilesService } from '../files/files.service';
import { PartnerOrganizationsService } from '../partner-organizations/partner-organizations.service';
import { documentTypeLabel } from './document-types';
import {
  CreateRequirementDto,
  ReviewRequirementDto,
  SubmitRequirementDto,
  SubmittedFileDto,
  UpdateRequirementDto,
} from './dto/requirement.dto';
import {
  Answers,
  buildFields,
  buildFileSlots,
  checkAnswers,
  FormError,
  LIMITS,
  missingFiles,
  RequirementField,
  RequirementFileSlot,
} from './form';

/** Applications nobody works on any more: nothing can be sent for them. */
const CLOSED: PartnerApplicationStatus[] = [
  PartnerApplicationStatus.REJECTED,
  PartnerApplicationStatus.WITHDRAWN,
];

const CHANGED =
  'This requirement was changed in the meantime. Look at it again and repeat.';

const INCLUDE = {
  files: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.ApplicationRequirementInclude;

type Row = Prisma.ApplicationRequirementGetPayload<{ include: typeof INCLUDE }>;

/** Who opens the application in a personal cabinet on the website. */
export type Audience = 'student' | 'agency' | 'none';

/**
 * What the CRM team asks of an applicant. Staff write it in edu-crm (as an
 * admin here); the student, or their agency, answers it in the cabinet.
 */
@Injectable()
export class ApplicationRequirementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
    private readonly applications: ApplicationDocumentsService,
    private readonly orgs: PartnerOrganizationsService,
  ) {}

  // ── Reading ────────────────────────────────────────────────────────────────

  async list(requester: Requester, ref: ApplicationRef) {
    await this.applications.assertAccess(requester, ref);
    const [rows, application] = await Promise.all([
      this.prisma.applicationRequirement.findMany({
        where: this.ownedBy(ref),
        include: INCLUDE,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      }),
      this.application(ref),
    ]);
    return {
      closed: CLOSED.includes(application.status),
      audience: await this.audience(ref, application.partnerId),
      requirements: rows.map((row) => this.toDto(row, requester)),
    };
  }

  /** What waits for the requester, over all their open applications. */
  async outstanding(requester: Requester) {
    const open = { status: { notIn: CLOSED } };
    let mine: Prisma.ApplicationRequirementWhereInput;
    if (requester.role === Role.PARTNER) {
      const partners = await this.orgs.resolveVisiblePartnerIds(
        requester.userId,
      );
      mine = { partnerApplication: { partnerId: { in: partners }, ...open } };
    } else {
      mine = {
        application: { profile: { userId: requester.userId }, ...open },
      };
    }
    const rows = await this.prisma.applicationRequirement.findMany({
      where: { ...mine, status: { in: [Status.OPEN, Status.RETURNED] } },
      // The returned ones first: the enum is declared after OPEN.
      orderBy: [{ status: 'desc' }, { createdAt: 'desc' }],
      take: 50,
      select: {
        id: true,
        title: true,
        status: true,
        applicationId: true,
        partnerApplicationId: true,
        createdAt: true,
      },
    });
    return rows;
  }

  // ── The CRM team ───────────────────────────────────────────────────────────

  async create(requester: Requester, dto: CreateRequirementDto) {
    const ref = this.applications.refFromDto(dto);
    await this.applications.assertAccess(requester, ref);
    const count = await this.prisma.applicationRequirement.count({
      where: this.ownedBy(ref),
    });
    if (count >= LIMITS.perApplication) {
      throw new InvalidDataException(
        'This application already has too many requirements',
      );
    }
    const form = this.form(dto);
    const row = await this.prisma.applicationRequirement.create({
      data: {
        ...this.ownedBy(ref),
        title: dto.title,
        description: dto.description?.trim() || null,
        fields: json(form.fields),
        fileSlots: json(form.fileSlots),
        createdByName: dto.actorName ?? null,
      },
      include: INCLUDE,
    });
    return this.toDto(row, requester);
  }

  /**
   * Changes what is asked. Answers to questions that stay are kept; when what
   * was already sent no longer answers everything, it is open again.
   */
  async update(requester: Requester, id: string, dto: UpdateRequirementDto) {
    const row = await this.load(id);
    const { fields, fileSlots } = this.form(dto, row);

    const slots = new Set(fileSlots.map((s) => s.id));
    const kept = row.files.filter((f) => slots.has(f.slotId));
    const dropped = row.files.filter((f) => !slots.has(f.slotId));
    const { answers, problems } = checkAnswers(fields, answersOf(row));
    const unanswered =
      Object.keys({ ...problems, ...missingFiles(fileSlots, kept) }).length > 0;
    const reopen = row.submittedAt !== null && unanswered;

    const updated = await this.write(row, dto.version, {
      title: dto.title,
      description: dto.description?.trim() || null,
      fields: json(fields),
      fileSlots: json(fileSlots),
      answers: json(answers),
      files: { deleteMany: { id: { in: dropped.map((f) => f.id) } } },
      ...(reopen &&
        row.status !== Status.RETURNED && {
          status: Status.OPEN,
          submittedAt: null,
          submittedByName: null,
          reviewNote: null,
          reviewedAt: null,
          reviewedByName: null,
        }),
    });
    await this.discard(dropped);
    return this.toDto(updated, requester);
  }

  async review(requester: Requester, id: string, dto: ReviewRequirementDto) {
    const row = await this.load(id);
    const decided = {
      reviewedAt: new Date(),
      reviewedByName: dto.actorName ?? null,
    };
    let data: Prisma.ApplicationRequirementUpdateInput;
    if (dto.action === 'approve') {
      // Also without an answer: it may have been brought in or told by phone.
      data = { status: Status.APPROVED, reviewNote: null, ...decided };
    } else if (dto.action === 'return') {
      if (row.submittedAt === null) {
        throw new InvalidDataException('Nothing was sent yet to return');
      }
      data = { status: Status.RETURNED, reviewNote: dto.note, ...decided };
    } else {
      data = {
        status: row.submittedAt === null ? Status.OPEN : Status.SUBMITTED,
        reviewNote: null,
        reviewedAt: null,
        reviewedByName: null,
      };
    }
    return this.toDto(await this.write(row, dto.version, data), requester);
  }

  async remove(id: string): Promise<void> {
    const row = await this.load(id);
    await this.prisma.applicationRequirement.deleteMany({ where: { id } });
    await this.discard(row.files);
  }

  // ── The applicant ──────────────────────────────────────────────────────────

  /**
   * Sends the answers for review. It can be sent again, changed, until it is
   * approved; `files` is everything it should now have.
   */
  async submit(requester: Requester, id: string, dto: SubmitRequirementDto) {
    const row = await this.load(id);
    const ref = refOf(row);
    await this.applications.assertAccess(requester, ref);
    const application = await this.application(ref);
    if (CLOSED.includes(application.status)) {
      throw new InvalidDataException('This application is closed', {
        code: 'closed',
      });
    }
    if (row.status === Status.APPROVED || row.version !== dto.version) {
      throw new ConflictException(CHANGED);
    }

    const fields = fieldsOf(row);
    const slots = slotsOf(row);
    const { answers, problems } = checkAnswers(fields, dto.answers ?? {});
    const sent = dto.files ?? [];
    const missing = missingFiles(slots, sent);
    if (Object.keys({ ...problems, ...missing }).length) {
      throw new InvalidDataException('Some answers are missing or not valid', {
        code: 'answers',
        fields: { ...problems, ...missing },
      });
    }
    const added = await this.checkFiles(row, slots, sent);
    const keep = new Set(sent.map((f) => f.id).filter(Boolean));
    const dropped = row.files.filter((f) => !keep.has(f.id));

    const updated = await this.write(row, dto.version, {
      status: Status.SUBMITTED,
      answers: json(answers),
      submittedAt: new Date(),
      submittedByName: await this.nameOf(requester),
      reviewNote: null,
      reviewedAt: null,
      reviewedByName: null,
      files: {
        deleteMany: { id: { in: dropped.map((f) => f.id) } },
        create: added,
      },
    });
    await this.discard(dropped);
    return this.toDto(updated, requester);
  }

  /** The new files among those sent, checked and ready to store. */
  private async checkFiles(
    row: Row,
    slots: RequirementFileSlot[],
    sent: SubmittedFileDto[],
  ) {
    const existing = new Map(row.files.map((f) => [f.id, f]));
    const perSlot = new Map<string, number>(slots.map((s) => [s.id, 0]));
    const added: Prisma.ApplicationRequirementFileCreateWithoutRequirementInput[] =
      [];
    for (const file of sent) {
      const count = perSlot.get(file.slotId);
      if (count === undefined) {
        throw new InvalidDataException('This file is not asked for');
      }
      if (count >= LIMITS.filesPerSlot) {
        throw new InvalidDataException(
          `Send up to ${LIMITS.filesPerSlot} files for each document`,
        );
      }
      perSlot.set(file.slotId, count + 1);
      if (file.id) {
        if (existing.get(file.id)?.slotId !== file.slotId) {
          throw new ConflictException(CHANGED);
        }
        existing.delete(file.id); // the same file can't be kept twice
        continue;
      }
      added.push({
        slotId: file.slotId,
        name: file.name!,
        fileUrl: this.files.toStorageKey(file.storageKey!),
        fileSize: file.fileSize ?? null,
        mimeType: file.mimeType ?? null,
      });
    }
    // Only what was really uploaded here, never a link to somewhere else.
    const keys = [...new Set(added.map((f) => f.fileUrl))];
    const uploaded = keys.length
      ? await this.prisma.file.findMany({
          where: { url: { in: keys } },
          select: { url: true },
        })
      : [];
    if (new Set(uploaded.map((f) => f.url)).size !== keys.length) {
      throw new InvalidDataException('A file was not uploaded, add it again');
    }
    return added;
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  /** Writes only on top of the version the writer saw. */
  private async write(
    row: Row,
    version: number,
    data: Prisma.ApplicationRequirementUpdateInput,
  ): Promise<Row> {
    try {
      return await this.prisma.applicationRequirement.update({
        where: { id: row.id, version },
        data: { ...data, version: { increment: 1 } },
        include: INCLUDE,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new ConflictException(CHANGED);
      }
      throw error;
    }
  }

  private async load(id: string): Promise<Row> {
    const row = await this.prisma.applicationRequirement.findUnique({
      where: { id },
      include: INCLUDE,
    });
    if (!row) throw new EntityNotFoundException('Requirement', id);
    return row;
  }

  private form(dto: CreateRequirementDto | UpdateRequirementDto, row?: Row) {
    try {
      return {
        fields: buildFields(dto.fields ?? [], row && fieldsOf(row)),
        fileSlots: buildFileSlots(dto.fileSlots ?? [], row && slotsOf(row)),
      };
    } catch (error) {
      if (error instanceof FormError) {
        throw new InvalidDataException(error.message);
      }
      throw error;
    }
  }

  private ownedBy(ref: ApplicationRef) {
    return ref.type === 'partner'
      ? { partnerApplicationId: ref.id }
      : { applicationId: ref.id };
  }

  private async application(
    ref: ApplicationRef,
  ): Promise<{ status: PartnerApplicationStatus; partnerId: string | null }> {
    const where = { id: ref.id };
    const row =
      ref.type === 'partner'
        ? await this.prisma.partnerApplication.findUnique({
            where,
            select: { status: true, partnerId: true },
          })
        : await this.prisma.application.findUnique({
            where,
            select: { status: true },
          });
    if (!row) throw new EntityNotFoundException('Application', ref.id);
    return { partnerId: null, ...row };
  }

  /** Students added in the CRM belong to its own agency, which has no cabinet. */
  private async audience(
    ref: ApplicationRef,
    partnerId: string | null,
  ): Promise<Audience> {
    if (ref.type === 'user' || !partnerId) return 'student';
    const org = await this.orgs.findOrgIdForUser(partnerId);
    return org === CRM_ORGANIZATION_ID ? 'none' : 'agency';
  }

  private async nameOf(requester: Requester): Promise<string | null> {
    if (requester.student) return requester.student.name || null;
    if (!requester.userId) return null;
    const user = await this.prisma.user.findUnique({
      where: { id: requester.userId },
      select: {
        email: true,
        profile: { select: { firstName: true, lastName: true } },
      },
    });
    const name = [user?.profile?.firstName, user?.profile?.lastName]
      .filter(Boolean)
      .join(' ')
      .trim();
    return name || user?.email || null;
  }

  /** Best effort, after the rows are gone: a file used elsewhere stays. */
  private async discard(files: { fileUrl: string }[]): Promise<void> {
    for (const url of new Set(files.map((f) => f.fileUrl))) {
      await this.files.deleteIfUnused(url);
    }
  }

  private toDto(row: Row, requester: Requester) {
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      status: row.status,
      version: row.version,
      fields: fieldsOf(row),
      fileSlots: slotsOf(row).map((slot) => ({
        ...slot,
        label: documentTypeLabel(slot.type),
      })),
      answers: answersOf(row),
      files: row.files.map((f) => ({
        id: f.id,
        slotId: f.slotId,
        name: f.name,
        url: this.files.toPublicUrl(f.fileUrl) ?? f.fileUrl,
        fileSize: f.fileSize,
        mimeType: f.mimeType,
        createdAt: f.createdAt,
      })),
      reviewNote: row.reviewNote,
      submittedAt: row.submittedAt,
      submittedByName: row.submittedByName,
      reviewedAt: row.reviewedAt,
      createdAt: row.createdAt,
      // Which employee it was is for the team only.
      ...(requester.role === Role.ADMIN && {
        createdByName: row.createdByName,
        reviewedByName: row.reviewedByName,
      }),
    };
  }
}

const json = (value: unknown) => value as Prisma.InputJsonValue;
const fieldsOf = (row: Row) => row.fields as unknown as RequirementField[];
const slotsOf = (row: Row) => row.fileSlots as unknown as RequirementFileSlot[];
const answersOf = (row: Row) => row.answers as unknown as Answers;

const refOf = (row: Row): ApplicationRef =>
  row.partnerApplicationId
    ? { type: 'partner', id: row.partnerApplicationId }
    : { type: 'user', id: row.applicationId! };
