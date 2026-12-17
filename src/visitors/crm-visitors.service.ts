import { Injectable } from '@nestjs/common';
import { PrismaService } from '../db/prisma.service';
import { PreferenceAnswers, storedAnswers } from '../matching/answers';
import { CEFR_BANDS, gradePercent, ieltsBand } from '../matching/scales';
import type { CrmVisitorsDto } from './dto';

/** A change is handed out only when it is this old, so that none committed late is missed. */
const SETTLED_MS = 3000;
const DAYS = 60;
const INTERESTS = 30;

/**
 * Grade and English on one scale each, worked out here where the scales are,
 * so that edu-crm can count without repeating them.
 */
const measured = ({ grade, english }: PreferenceAnswers) => ({
  gradePercent: grade ? Math.round(gradePercent(grade)) : null,
  englishBand: !english
    ? null
    : 'test' in english
      ? ieltsBand(english.test, english.score)
      : CEFR_BANDS[english.level],
});

/**
 * Visitors for edu-crm, in the order they changed. The CRM keeps a copy and
 * asks for what is new after the last one it has (docs/visitors-and-matching.md).
 */
@Injectable()
export class CrmVisitorsService {
  constructor(private readonly prisma: PrismaService) {}

  async page({ after, afterId = '', limit = 200 }: CrmVisitorsDto) {
    const since = new Date(after ?? 0);
    const from = Number.isNaN(since.getTime()) ? new Date(0) : since;
    const rows = await this.prisma.visitor.findMany({
      where: {
        changedAt: { lt: new Date(Date.now() - SETTLED_MS) },
        OR: [
          { changedAt: { gt: from } },
          { changedAt: from, id: { gt: afterId } },
        ],
      },
      orderBy: [{ changedAt: 'asc' }, { id: 'asc' }],
      take: limit,
      // The key to the browser stays here.
      omit: { tokenHash: true },
      include: {
        preference: true,
        user: { select: { studyPreference: true } },
        interests: {
          orderBy: [{ views: 'desc' }, { lastAt: 'desc' }],
          take: INTERESTS,
          select: {
            universityId: true,
            views: true,
            firstAt: true,
            lastAt: true,
          },
        },
        days: {
          orderBy: { day: 'desc' },
          take: DAYS,
          select: { day: true, sessions: true, views: true },
        },
      },
    });

    const last = rows[rows.length - 1];
    return {
      visitors: rows.map(
        ({ preference, user, interests, days, deletedAt, ...visitor }) => {
          // Deleted, or no customer: edu-crm drops its copy.
          if (deletedAt || visitor.kind === 'STAFF') {
            return { id: visitor.id, gone: true, changedAt: visitor.changedAt };
          }
          const theirs = user?.studyPreference ?? preference;
          const answers = storedAnswers(theirs?.answers);
          return {
            ...visitor,
            gone: false,
            answers,
            ...measured(answers),
            answersCompletedAt: theirs?.completedAt ?? null,
            answersUpdatedAt: theirs?.updatedAt ?? null,
            interests,
            days: days.map(({ day, ...counts }) => ({
              day: day.toISOString().slice(0, 10),
              ...counts,
            })),
          };
        },
      ),
      next: last ? { after: last.changedAt, afterId: last.id } : null,
      more: rows.length === limit,
    };
  }
}
