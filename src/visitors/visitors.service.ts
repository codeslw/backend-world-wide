import { Injectable, Logger } from '@nestjs/common';
import { Prisma, StudyPreference, Visitor } from '@prisma/client';
import type { Request, Response } from 'express';
import { Role } from '../common/enum/roles.enum';
import { PrismaService } from '../db/prisma.service';
import { PreferenceAnswers, storedAnswers } from '../matching/answers';
import { MatchingService } from '../matching/matching.service';
import { SavePreferencesDto, VisitorEventDto, VisitorSessionDto } from './dto';
import { forgetVisitors } from './forget';
import { handOver } from './hand-over';
import { mayPrompt, wasAbandoned } from './prompt';
import {
  asksForPrivacy,
  isBot,
  readArrival,
  readDevice,
  tashkentDay,
} from './traffic';
import {
  clearToken,
  hashToken,
  newToken,
  readToken,
  writeToken,
} from './visitor-token';

/** A pause this long ends a visit. The next page begins another. */
const VISIT_GAP_MS = 30 * 60 * 1000;
/** Signing in this soon after the account was made is the end of signing up. */
const SIGN_UP_MS = 60 * 60 * 1000;

type SignedIn = { userId: string; role: Role };
type KnownVisitor = Visitor & { preference: StudyPreference | null };
type VisitorRequest = Request & { user?: any };

/** What the site needs to know when a page is opened. */
export interface VisitorState {
  /** The cookie has just been set. Ask again: only if it comes back does it work. */
  confirm?: true;
  /** False for robots and browsers that refuse cookies; the site then keeps the answers itself. */
  known: boolean;
  /** An administrator or agency: no form, no statistics. */
  staff: boolean;
  quiz: { prompt: boolean; step: number; completed: boolean };
  /** Their answers; the account's once they are signed in. */
  answers: PreferenceAnswers | null;
  /** Answers given here before signing in to an account that has others. */
  deviceAnswers: PreferenceAnswers | null;
  /** From the profile, to fill in the form with. */
  suggested: PreferenceAnswers | null;
}

const NOBODY: VisitorState = {
  known: false,
  staff: false,
  quiz: { prompt: false, step: 0, completed: false },
  answers: null,
  deviceAnswers: null,
  suggested: null,
};

const isUnique = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';

const signedIn = (req: VisitorRequest): SignedIn | null =>
  req.user?.userId ? { userId: req.user.userId, role: req.user.role } : null;

const given = (row: StudyPreference | null | undefined): PreferenceAnswers =>
  storedAnswers(row?.answers);
const isEmpty = (answers: PreferenceAnswers) =>
  Object.keys(answers).length === 0;

/**
 * Visitors of the public site: recognising them without knowing who they are,
 * keeping their answers, and handing both over to the account they sign up
 * for. See docs/visitors-and-matching.md.
 */
@Injectable()
export class VisitorsService {
  private readonly logger = new Logger(VisitorsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly matching: MatchingService,
  ) {}

  /**
   * Called when a page is opened and after signing in. Recognises the browser
   * or begins a new visitor, ties it to the account of whoever is signed in and
   * returns what the site has to know.
   */
  async session(
    req: VisitorRequest,
    res: Response,
    dto: VisitorSessionDto,
  ): Promise<VisitorState> {
    if (isBot(req.headers['user-agent'])) return NOBODY;
    const user = signedIn(req);
    const token = readToken(req);
    if (!token) {
      if (dto.confirm) return this.withoutCookie(user);
      writeToken(res, newToken());
      return { ...NOBODY, confirm: true };
    }
    let visitor = await this.arrive(token, req, dto);
    if (user) {
      if (this.isSomebodyElse(visitor, user)) {
        // Another person on the same device: the cookie stays with the first.
        const fresh = newToken();
        writeToken(res, fresh);
        visitor = await this.arrive(fresh, req, dto);
      } else {
        writeToken(res, token);
      }
      visitor = await this.link(visitor, user);
    } else {
      writeToken(res, token);
    }
    return this.state(visitor, user);
  }

  /** Logging out: whoever uses the device next must not see these answers. */
  async leave(req: VisitorRequest, res: Response): Promise<void> {
    const visitor = await this.current(req);
    // Staff have nothing to hide here and stay out of the statistics.
    if (visitor?.kind !== 'STAFF') clearToken(res);
  }

  /** "Delete my answers": the answers and all that was noticed on the way. */
  async forget(req: VisitorRequest, res: Response): Promise<void> {
    const visitor = await this.current(req);
    const userId = signedIn(req)?.userId ?? null;
    await this.prisma.$transaction(async (tx) => {
      if (userId) await tx.studyPreference.deleteMany({ where: { userId } });
      const which: Prisma.VisitorWhereInput[] = [];
      if (visitor) which.push({ id: visitor.id });
      if (userId) which.push({ userId });
      if (which.length) await forgetVisitors(tx, { OR: which });
    });
    clearToken(res);
  }

  async record(req: VisitorRequest, events: VisitorEventDto[]): Promise<void> {
    const visitor = await this.current(req);
    if (!visitor || visitor.kind === 'STAFF') return;
    const now = new Date();
    const has = (type: VisitorEventDto['type']) =>
      events.some((event) => event.type === type);

    const silent = asksForPrivacy(req.headers);
    const views = silent
      ? 0
      : events.filter((event) => event.type === 'page').length;
    const opened = new Map<string, number>();
    for (const { type, universityId } of silent ? [] : events) {
      if (type !== 'university' || !universityId) continue;
      opened.set(universityId, (opened.get(universityId) ?? 0) + 1);
    }

    const shownAgain = has('quiz_shown') && wasAbandoned(visitor);
    const dismissed = has('quiz_dismissed') && !visitor.quizCompletedAt;
    await this.touch(visitor, now, views, {
      ...(has('quiz_shown') && { quizShownAt: now }),
      ...(has('quiz_started') &&
        !visitor.quizStartedAt && { quizStartedAt: now }),
      ...(dismissed && { quizDismissedAt: now }),
      ...((shownAgain || dismissed) && {
        quizDismissals: {
          increment: Number(shownAgain) + Number(dismissed),
        },
      }),
      ...(has('matches_viewed') &&
        !visitor.matchesViewedAt && { matchesViewedAt: now }),
    });
    if (opened.size) await this.noteInterest(visitor.id, opened, now);
  }

  /** Keeps the answers. Returns false when there is nobody to keep them for. */
  async save(
    req: VisitorRequest,
    answers: PreferenceAnswers,
    { step, completed }: SavePreferencesDto,
  ): Promise<boolean> {
    const user = signedIn(req);
    let visitor = await this.current(req);
    // Advisers try the form out with made-up students.
    if (user ? user.role !== Role.CLIENT : visitor?.kind === 'STAFF') {
      return false;
    }
    // Signed in, and the device not yet theirs: only the account counts.
    if (user && visitor?.userId !== user.userId) visitor = null;
    const owner = user
      ? { userId: user.userId }
      : visitor
        ? { visitorId: visitor.id }
        : null;
    if (!owner) return false;

    const now = new Date();
    const data = { answers: answers as Prisma.InputJsonValue, step };
    const before = await this.prisma.studyPreference.findFirst({
      where: owner,
      select: { step: true, completedAt: true },
    });
    const completedAt = before?.completedAt ?? (completed ? now : null);
    const furthest = Math.max(step, before?.step ?? 0);
    await this.prisma.studyPreference.upsert({
      where: owner as Prisma.StudyPreferenceWhereUniqueInput,
      create: { ...owner, ...data, completedAt },
      update: { ...data, step: furthest, completedAt },
    });

    const matchResult = (await this.matching.result(
      answers,
      user?.userId,
    )) as unknown as Prisma.InputJsonValue;
    if (visitor) {
      await this.touch(visitor, now, 0, {
        quizStartedAt: visitor.quizStartedAt ?? now,
        quizStep: Math.max(visitor.quizStep, step),
        quizCompletedAt: visitor.quizCompletedAt ?? (completed ? now : null),
        matchResult,
      });
    }
    if (user) {
      // Their other devices show the same answers, so edu-crm has to hear it.
      await this.prisma.visitor.updateMany({
        where: { userId: user.userId, NOT: { id: visitor?.id ?? '' } },
        data: { matchResult },
      });
    }
    return true;
  }

  /** The account and the device had different answers; the person has chosen. */
  async choose(
    req: VisitorRequest,
    keep: 'account' | 'device',
  ): Promise<VisitorState> {
    const visitor = await this.current(req);
    const user = signedIn(req);
    if (!visitor || !user || visitor.userId !== user.userId) {
      return this.state(visitor, user);
    }
    const own = visitor.preference;
    if (own) {
      await this.prisma.$transaction(async (tx) => {
        if (keep === 'device') await this.move(tx, own.id, user.userId);
        else await tx.studyPreference.delete({ where: { id: own.id } });
      });
    }
    return this.state({ ...visitor, preference: null }, user);
  }

  /**
   * The visitor who sends a request, to put next to it. Never throws: a person
   * who leaves their number must not lose it over a statistic.
   */
  async requesting(req: VisitorRequest): Promise<string | null> {
    try {
      const visitor = await this.current(req);
      if (!visitor || visitor.kind === 'STAFF') return null;
      if (!visitor.requestedAt) {
        await this.prisma.visitor.update({
          where: { id: visitor.id },
          data: { requestedAt: new Date() },
        });
      }
      return visitor.id;
    } catch (error) {
      this.logger.error(`Could not tell who sends a request: ${error}`);
      return null;
    }
  }

  /** A client has sent their first application. */
  async applied(userId: string): Promise<void> {
    try {
      await this.prisma.visitor.updateMany({
        where: { userId, appliedAt: null },
        data: { appliedAt: new Date() },
      });
    } catch (error) {
      this.logger.error(`Could not note an application: ${error}`);
    }
  }

  // ---------------------------------------------------------------------------

  private async current(req: VisitorRequest): Promise<KnownVisitor | null> {
    const token = readToken(req);
    return token ? this.find(token) : null;
  }

  private find(token: string): Promise<KnownVisitor | null> {
    return this.prisma.visitor.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { preference: true },
    });
  }

  /** Finds the visitor and notes the visit, or begins a new one. */
  private async arrive(
    token: string,
    req: VisitorRequest,
    dto: VisitorSessionDto,
  ): Promise<KnownVisitor> {
    const now = new Date();
    const userAgent = req.headers['user-agent'] ?? '';
    const silent = asksForPrivacy(req.headers);
    const arrival = readArrival({
      url: dto.url,
      referrer: dto.referrer,
      userAgent,
      siteHost: req.headers.origin?.replace(/^https?:\/\//, ''),
    });
    const source = silent ? 'hidden' : arrival.source;
    const using = {
      ...readDevice(userAgent, dto.touch),
      locale: dto.locale ?? null,
      timezone: dto.timezone ?? null,
    };

    const known = await this.find(token);
    if (known) {
      const isNewVisit =
        now.getTime() - known.lastSeenAt.getTime() > VISIT_GAP_MS;
      return this.touch(known, now, 0, {
        ...using,
        ...(isNewVisit && { lastSource: source }),
      });
    }
    try {
      return await this.prisma.visitor.create({
        data: {
          tokenHash: hashToken(token),
          ...using,
          ...(silent ? {} : arrival),
          source,
          lastSource: source,
          days: { create: { day: tashkentDay(now) } },
        },
        include: { preference: true },
      });
    } catch (error) {
      // Two tabs opened at once.
      const other = isUnique(error) ? await this.find(token) : null;
      if (!other) throw error;
      return other;
    }
  }

  /** Every sign of life goes through here: it counts visits, days and pages. */
  private async touch(
    visitor: KnownVisitor,
    now: Date,
    views: number,
    data: Prisma.VisitorUpdateInput,
  ): Promise<KnownVisitor> {
    const isNewVisit =
      now.getTime() - visitor.lastSeenAt.getTime() > VISIT_GAP_MS;
    const day = tashkentDay(now);
    const sessions = Number(isNewVisit);
    const [updated] = await this.prisma.$transaction([
      this.prisma.visitor.update({
        where: { id: visitor.id },
        data: {
          ...data,
          lastSeenAt: now,
          ...(isNewVisit && { sessionCount: { increment: 1 } }),
        },
        include: { preference: true },
      }),
      this.prisma.visitorDay.upsert({
        where: { visitorId_day: { visitorId: visitor.id, day } },
        create: { visitorId: visitor.id, day, sessions, views },
        update: {
          sessions: { increment: sessions },
          views: { increment: views },
        },
      }),
    ]);
    return updated;
  }

  private async noteInterest(
    visitorId: string,
    opened: Map<string, number>,
    now: Date,
  ) {
    // An id from an old link may belong to a university that is gone.
    const known = await this.prisma.university.findMany({
      where: { id: { in: [...opened.keys()] } },
      select: { id: true },
    });
    await this.prisma.$transaction(
      known.map(({ id: universityId }) => {
        const views = opened.get(universityId)!;
        return this.prisma.visitorInterest.upsert({
          where: { visitorId_universityId: { visitorId, universityId } },
          create: { visitorId, universityId, views },
          update: { views: { increment: views }, lastAt: now },
        });
      }),
    );
  }

  /** Whether the device already belongs to another account. */
  private isSomebodyElse(visitor: Visitor, user: SignedIn): boolean {
    return user.role === Role.CLIENT
      ? visitor.kind === 'STAFF' ||
          (visitor.userId !== null && visitor.userId !== user.userId)
      : visitor.userId !== null;
  }

  /** Ties the visitor to an account and hands over the answers. */
  private async link(
    visitor: KnownVisitor,
    user: SignedIn,
  ): Promise<KnownVisitor> {
    if (user.role !== Role.CLIENT) {
      return visitor.kind === 'STAFF'
        ? visitor
        : this.prisma.visitor.update({
            where: { id: visitor.id },
            data: {
              kind: 'STAFF',
              matchResult: Prisma.DbNull,
              preference: { delete: !!visitor.preference || undefined },
            },
            include: { preference: true },
          });
    }

    const now = new Date();
    if (visitor.userId === null) {
      const account = await this.prisma.user.findUnique({
        where: { id: user.userId },
        select: { createdAt: true },
      });
      // Deleted, with a token that is still good for some minutes.
      if (!account) return visitor;
      const isNew = now.getTime() - account.createdAt.getTime() < SIGN_UP_MS;
      visitor = await this.prisma.visitor.update({
        where: { id: visitor.id },
        data: {
          kind: 'CLIENT',
          userId: user.userId,
          signedInAt: now,
          ...(isNew && { signedUpAt: now }),
        },
        include: { preference: true },
      });
    }
    return this.handOver(visitor, user.userId);
  }

  /** Gives the answers from before signing in to the account. */
  private async handOver(
    visitor: KnownVisitor,
    userId: string,
  ): Promise<KnownVisitor> {
    const own = visitor.preference;
    if (!own) return visitor;
    const device = { answers: given(own), completedAt: own.completedAt };
    try {
      const decision = await this.prisma.$transaction(async (tx) => {
        const row = await tx.studyPreference.findUnique({ where: { userId } });
        const account = row && {
          answers: given(row),
          completedAt: row.completedAt,
        };
        const decision = handOver(device, account);
        if (decision === 'drop') {
          await tx.studyPreference.delete({ where: { id: own.id } });
        } else if (decision === 'merge') {
          await tx.studyPreference.update({
            where: { id: own.id },
            data: {
              answers: {
                ...account!.answers,
                ...device.answers,
              } as Prisma.InputJsonValue,
              step: Math.max(own.step, row!.step),
            },
          });
        }
        if (decision === 'move' || decision === 'merge') {
          await this.move(tx, own.id, userId);
        }
        return decision;
      });
      return decision === 'ask' ? visitor : { ...visitor, preference: null };
    } catch (error) {
      // Another tab was faster.
      this.logger.warn(`Answers of visitor ${visitor.id} not moved: ${error}`);
      return (await this.prisma.visitor.findUnique({
        where: { id: visitor.id },
        include: { preference: true },
      }))!;
    }
  }

  /** A visitor's answers become the account's, in place of what it had. */
  private async move(
    tx: Prisma.TransactionClient,
    preferenceId: string,
    userId: string,
  ) {
    await tx.studyPreference.deleteMany({ where: { userId } });
    await tx.studyPreference.update({
      where: { id: preferenceId },
      data: { visitorId: null, userId },
    });
  }

  private async state(
    visitor: KnownVisitor | null,
    user: SignedIn | null,
  ): Promise<VisitorState> {
    if (user ? user.role !== Role.CLIENT : visitor?.kind === 'STAFF') {
      return { ...NOBODY, known: visitor !== null, staff: true };
    }
    // Their session ran out, but they did not log out: it is still their device.
    const accountId = user
      ? user.userId
      : visitor?.preference
        ? null
        : visitor?.userId;
    const row = accountId
      ? await this.prisma.studyPreference.findUnique({
          where: { userId: accountId },
        })
      : visitor?.preference;
    const answers = given(row);
    const facts =
      user && isEmpty(answers)
        ? (await this.matching.facts(user.userId))?.answers
        : undefined;
    const completed = Boolean(row?.completedAt);
    return {
      known: visitor !== null,
      staff: false,
      quiz: {
        prompt: !completed && (!visitor || mayPrompt(visitor, new Date())),
        step: row?.step ?? 0,
        completed,
      },
      answers: isEmpty(answers) ? null : answers,
      deviceAnswers:
        user && visitor?.preference ? given(visitor.preference) : null,
      suggested: facts && !isEmpty(facts) ? facts : null,
    };
  }

  /** No cookie to go by: an account still has its answers. */
  private withoutCookie(user: SignedIn | null): Promise<VisitorState> {
    return this.state(null, user);
  }
}
