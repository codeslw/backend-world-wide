import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../db/prisma.service';
import { MatchingCatalog } from '../matching/catalog.service';
import type { Names } from '../matching/facts';
import {
  AssistantService,
  KEPT_DAYS,
  TASHKENT,
  today,
} from './assistant.service';
import {
  ConversationListDto,
  OUTCOMES,
  QuestionListDto,
  ReportRangeDto,
} from './report.dto';
import type { Outcome, TranscriptEntry } from './types';

const DAY = 24 * 60 * 60 * 1000;
/** Longer ones would only make the charts unreadable. */
const LONGEST_RANGE = 366;
const MOST_IN_A_LIST = 10;

/** Everything that left the visitor without an answer, except their own stop. */
const FAILED = OUTCOMES.filter(
  (outcome) => outcome !== 'answered' && outcome !== 'stopped',
);

export interface Totals {
  questions: number;
  conversations: number;
  answered: number;
  stopped: number;
  failed: number;
  signedIn: number;
  offeredCall: number;
  costUsd: number;
  tokens: number;
  firstWordMs: number | null;
  totalMs: number | null;
  slowMs: number | null;
}

export interface Count {
  key: string;
  count: number;
}

/** The moment a day in Tashkent begins, as the database keeps it (UTC). */
const startOf = (day: string, plusDays = 0): Date => {
  const start = new Date(`${day}T00:00:00Z`);
  // "2026-02-31" would silently become a day in March.
  if (Number.isNaN(+start) || start.toISOString().slice(0, 10) !== day) {
    throw new BadRequestException(`There is no day ${day}`);
  }
  return new Date(start.getTime() + plusDays * DAY - TASHKENT);
};

/** A Date would be compared in the time zone of the database session. */
const at = (moment: Date) =>
  Prisma.sql`CAST(${moment.toISOString().slice(0, 23)} AS timestamp)`;

const within = (from: Date, to: Date) =>
  Prisma.sql`"createdAt" >= ${at(from)} AND "createdAt" < ${at(to)}`;

const LOCAL = Prisma.sql`"createdAt" + interval '5 hours'`;

/** What is typed in is searched as it is: % and _ have no special meaning. */
const containing = (words: string) => `%${words.replace(/[\\%_]/g, '\\$&')}%`;

/** Statistics, conversations and logs of the assistant for the admin panel. */
@Injectable()
export class AssistantReport {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: MatchingCatalog,
    private readonly assistant: AssistantService,
  ) {}

  /** Whether it is on, and how much of today's limit is used. */
  async status() {
    const [day, first, rates] = await Promise.all([
      this.prisma.assistantDay.findUnique({
        where: { day: today() },
        select: { questions: true },
      }),
      this.prisma.assistantQuestion.findFirst({
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true },
      }),
      this.catalog.rates(),
    ]);
    return {
      enabled: this.assistant.enabled,
      model: this.assistant.model,
      // Questions over the limit are counted as well, but not answered.
      questionsToday: Math.min(day?.questions ?? 0, this.assistant.dailyLimit),
      dailyLimit: this.assistant.dailyLimit,
      /** Nothing was logged before this. */
      since: first?.createdAt ?? null,
      textKeptDays: KEPT_DAYS,
      uzsPerUsd: rates.UZS,
    };
  }

  async statistics(range: ReportRangeDto) {
    const from = startOf(range.from);
    const to = startOf(range.to, 1);
    const days = Math.round((to.getTime() - from.getTime()) / DAY);
    if (days < 1) throw new BadRequestException('"to" is before "from"');
    if (days > LONGEST_RANGE) {
      throw new BadRequestException(`At most ${LONGEST_RANGE} days`);
    }
    const before = new Date(from.getTime() - days * DAY);
    const here = within(from, to);

    const [totals, previous, daily, hours, languages, outcomes, pages, tools] =
      await Promise.all([
        this.totals(here),
        this.totals(within(before, from)),
        this.prisma.$queryRaw<
          (Record<'answered' | 'stopped' | 'failed', number> & {
            day: string;
            conversations: number;
            costUsd: number;
          })[]
        >`
          SELECT to_char(${LOCAL}, 'YYYY-MM-DD') AS day,
                 count(*) FILTER (WHERE outcome = 'answered')::int AS answered,
                 count(*) FILTER (WHERE outcome = 'stopped')::int AS stopped,
                 count(*) FILTER (WHERE outcome NOT IN ('answered', 'stopped'))::int AS failed,
                 count(DISTINCT "conversationId")::int AS conversations,
                 sum("costUsd")::float8 AS "costUsd"
          FROM assistant_questions WHERE ${here}
          GROUP BY 1 ORDER BY 1`,
        this.prisma.$queryRaw<{ hour: number; count: number }[]>`
          SELECT extract(hour FROM ${LOCAL})::int AS hour, count(*)::int AS count
          FROM assistant_questions WHERE ${here} GROUP BY 1`,
        this.count(Prisma.sql`language`, here),
        this.count(Prisma.sql`outcome`, here),
        // "/universities/<id>" counts as "universities", the home page as "".
        this.count(
          Prisma.sql`split_part(page, '/', 2)`,
          Prisma.sql`${here} AND page IS NOT NULL`,
        ),
        this.prisma.$queryRaw<Count[]>`
          SELECT tool AS key, count(*)::int AS count
          FROM assistant_questions, unnest(tools) AS tool
          WHERE ${here} GROUP BY 1 ORDER BY 2 DESC, 1`,
      ]);

    const byDay = new Map(daily.map((row) => [row.day, row]));
    const byHour = new Map(hours.map((row) => [row.hour, row.count]));
    return {
      totals,
      previous,
      daily: Array.from({ length: days }, (_, i) => {
        const day = new Date(from.getTime() + TASHKENT + i * DAY)
          .toISOString()
          .slice(0, 10);
        return (
          byDay.get(day) ?? {
            day,
            answered: 0,
            stopped: 0,
            failed: 0,
            conversations: 0,
            costUsd: 0,
          }
        );
      }),
      hours: Array.from({ length: 24 }, (_, hour) => byHour.get(hour) ?? 0),
      languages,
      outcomes,
      pages: pages.slice(0, MOST_IN_A_LIST),
      tools,
      ...(await this.shown(here)),
    };
  }

  async conversations(query: ConversationListDto) {
    const { search, language, page, limit } = query;
    // Those that were opened but never got an answer have nothing to read.
    const where = [Prisma.sql`c.turns > 0`];
    if (query.from) {
      where.push(Prisma.sql`c."updatedAt" >= ${at(startOf(query.from))}`);
    }
    if (query.to) {
      where.push(Prisma.sql`c."updatedAt" < ${at(startOf(query.to, 1))}`);
    }
    if (language) {
      where.push(Prisma.sql`EXISTS (
        SELECT 1 FROM assistant_questions q
        WHERE q."conversationId" = c.id AND q.language = ${language})`);
    }
    if (search) {
      where.push(Prisma.sql`EXISTS (
        SELECT 1 FROM jsonb_array_elements(c.transcript) entry
        WHERE entry->>'text' ILIKE ${containing(search)})`);
    }
    const all = Prisma.join(where, ' AND ');
    const [items, [{ total }]] = await Promise.all([
      this.prisma.$queryRaw<
        {
          id: string;
          createdAt: Date;
          updatedAt: Date;
          turns: number;
          firstQuestion: string | null;
          language: string | null;
          signedIn: boolean | null;
          failed: number;
          costUsd: number | null;
        }[]
      >`
        SELECT c.id, c."createdAt", c."updatedAt", c.turns,
               left(c.transcript->0->>'text', 300) AS "firstQuestion",
               q.language, q."signedIn", coalesce(q.failed, 0)::int AS failed, q."costUsd"
        FROM assistant_conversations c
        LEFT JOIN LATERAL (
          SELECT (array_agg(language ORDER BY "createdAt" DESC))[1] AS language,
                 bool_or("signedIn") AS "signedIn",
                 count(*) FILTER (WHERE outcome NOT IN ('answered', 'stopped')) AS failed,
                 sum("costUsd")::float8 AS "costUsd"
          FROM assistant_questions WHERE "conversationId" = c.id
        ) q ON true
        WHERE ${all}
        ORDER BY c."updatedAt" DESC, c.id
        LIMIT ${limit} OFFSET ${(page - 1) * limit}`,
      this.prisma.$queryRaw<{ total: number }[]>`
        SELECT count(*)::int AS total FROM assistant_conversations c WHERE ${all}`,
    ]);
    return { items, total, page, limit };
  }

  /** One conversation as the visitor saw it, with what we know of each question. */
  async conversation(id: string) {
    const [row, questions] = await Promise.all([
      this.prisma.assistantConversation.findUnique({
        where: { id },
        select: {
          id: true,
          createdAt: true,
          updatedAt: true,
          turns: true,
          transcript: true,
        },
      }),
      this.prisma.assistantQuestion.findMany({
        where: { conversationId: id },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    if (!row) throw new NotFoundException('Conversation not found');
    const { transcript, ...conversation } = row;
    return {
      ...conversation,
      entries: transcript as unknown as TranscriptEntry[],
      questions,
    };
  }

  async questions(query: QuestionListDto) {
    const { from, to, search, language, outcome, tool, page, limit } = query;
    const where: Prisma.AssistantQuestionWhereInput = {
      language,
      outcome: outcome === 'failed' ? { in: FAILED } : outcome,
      ...(tool && { tools: { has: tool } }),
      ...(search && {
        text: {
          contains: search.replace(/[\\%_]/g, '\\$&'),
          mode: 'insensitive',
        },
      }),
      ...((from || to) && {
        createdAt: {
          ...(from && { gte: startOf(from) }),
          ...(to && { lt: startOf(to, 1) }),
        },
      }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.assistantQuestion.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.assistantQuestion.count({ where }),
    ]);
    // A link to a conversation only where there is still something to read.
    const readable = new Set(
      (
        await this.prisma.assistantConversation.findMany({
          where: {
            id: { in: rows.map((row) => row.conversationId) },
            turns: { gt: 0 },
          },
          select: { id: true },
        })
      ).map(({ id }) => id),
    );
    return {
      items: rows.map((row) => ({
        ...row,
        outcome: row.outcome as Outcome,
        readable: readable.has(row.conversationId),
      })),
      total,
      page,
      limit,
    };
  }

  private async totals(where: Prisma.Sql): Promise<Totals> {
    const [row] = await this.prisma.$queryRaw<Totals[]>`
      SELECT count(*)::int AS questions,
             count(DISTINCT "conversationId")::int AS conversations,
             count(*) FILTER (WHERE outcome = 'answered')::int AS answered,
             count(*) FILTER (WHERE outcome = 'stopped')::int AS stopped,
             count(*) FILTER (WHERE outcome NOT IN ('answered', 'stopped'))::int AS failed,
             count(*) FILTER (WHERE "signedIn")::int AS "signedIn",
             count(*) FILTER (WHERE "offeredCall")::int AS "offeredCall",
             coalesce(sum("costUsd"), 0)::float8 AS "costUsd",
             coalesce(sum("inputTokens"::bigint + "cacheReadTokens" + "cacheWriteTokens"
                          + "outputTokens"), 0)::float8 AS tokens,
             (percentile_cont(0.5) WITHIN GROUP (ORDER BY "firstWordMs")
               FILTER (WHERE outcome = 'answered'))::float8 AS "firstWordMs",
             (percentile_cont(0.5) WITHIN GROUP (ORDER BY "totalMs")
               FILTER (WHERE outcome = 'answered'))::float8 AS "totalMs",
             (percentile_cont(0.95) WITHIN GROUP (ORDER BY "totalMs")
               FILTER (WHERE outcome = 'answered'))::float8 AS "slowMs"
      FROM assistant_questions WHERE ${where}`;
    return row;
  }

  private count(what: Prisma.Sql, where: Prisma.Sql) {
    return this.prisma.$queryRaw<Count[]>`
      SELECT ${what} AS key, count(*)::int AS count
      FROM assistant_questions WHERE ${where} GROUP BY 1 ORDER BY 2 DESC, 1`;
  }

  /** Universities and countries in the answers; a program counts for its own. */
  private async shown(where: Prisma.Sql) {
    const [rows, { universities }] = await Promise.all([
      // One question counts once for a card, however often it is repeated.
      this.prisma.$queryRaw<{ id: string; cards: string[] }[]>`
        SELECT id, cards FROM assistant_questions
        WHERE ${where} AND cardinality(cards) > 0`,
      this.catalog.get(),
    ]);
    const known = new Map(universities.map((u) => [u.id, u]));
    const ofProgram = new Map(
      universities.flatMap((u) => u.programs.map((p) => [p.id, u.id] as const)),
    );
    const perUniversity = new Map<string, number>();
    const perCountry = new Map<number, { name: Names; count: number }>();
    for (const { cards } of rows) {
      const ids = new Set<string>();
      for (const card of cards) {
        const [kind, id] = card.split(':');
        const university = kind === 'program' ? ofProgram.get(id) : id;
        // Deleted from the catalog since, or a scholarship.
        if (university && known.has(university)) ids.add(university);
      }
      const codes = new Set<number>();
      for (const id of ids) {
        perUniversity.set(id, (perUniversity.get(id) ?? 0) + 1);
        codes.add(known.get(id)!.countryCode);
      }
      for (const code of codes) {
        const before = perCountry.get(code);
        const name = [...ids]
          .map((id) => known.get(id)!)
          .find((u) => u.countryCode === code)!.country;
        perCountry.set(code, { name, count: (before?.count ?? 0) + 1 });
      }
    }
    return {
      universities: [...perUniversity]
        .sort((a, b) => b[1] - a[1])
        .slice(0, MOST_IN_A_LIST)
        .map(([id, count]) => {
          const { name, logoUrl, country } = known.get(id)!;
          return { id, name, logoUrl, country, count };
        }),
      countries: [...perCountry]
        .sort((a, b) => b[1].count - a[1].count)
        .slice(0, MOST_IN_A_LIST)
        .map(([code, { name, count }]) => ({ code, name, count })),
    };
  }
}
