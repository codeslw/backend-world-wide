import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../db/prisma.service';
import type { Level } from './answers';
import type { Catalog, Price, ProgramFacts, UniversityFacts } from './facts';
import { fieldFromTitle } from './fields';
import { buildRequirement } from './requirements';
import { intakeState, termOf } from './terms';

const FRESH_MS = 10 * 60 * 1000;

/** Fees below this are placeholders for "ask us" (0, 1, 12). Same rule as on the site. */
const MIN_REAL_FEE = 50;

/**
 * Units of a currency for one US dollar, for the day no rates are stored. Only
 * the order of prices depends on them; shown prices keep their own currency.
 */
const FALLBACK_RATES: Record<string, number> = {
  USD: 1,
  EUR: 0.89,
  GBP: 0.76,
  CHF: 0.84,
  MYR: 4.2,
  KRW: 1400,
  JPY: 150,
  PLN: 3.7,
  CZK: 21.5,
  HUF: 350,
  TRY: 42,
  AED: 3.67,
  CAD: 1.38,
  CNY: 7.1,
  RUB: 85,
  UZS: 12000,
};

/**
 * The whole catalog in memory, reduced to what matching needs. It is read from
 * the database at most every ten minutes; while it is being renewed everybody
 * keeps using the last one.
 */
@Injectable()
export class MatchingCatalog {
  private readonly logger = new Logger(MatchingCatalog.name);
  private catalog?: Catalog;
  private loading?: Promise<Catalog>;

  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<Catalog> {
    const stale =
      !this.catalog || Date.now() - this.catalog.builtAt.getTime() > FRESH_MS;
    if (stale && !this.loading) {
      this.loading = this.load()
        .then((catalog) => (this.catalog = catalog))
        .finally(() => (this.loading = undefined));
      // Nobody may be waiting for this one; the old catalog stays in use.
      this.loading.catch((error) =>
        this.logger.error(`Could not read the catalog: ${error}`),
      );
    }
    return this.catalog ?? this.loading!;
  }

  private async load(): Promise<Catalog> {
    const started = Date.now();
    const now = new Date();
    const [rates, faculties, universities, programs] = await Promise.all([
      this.rates(),
      this.prisma.faculty.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
        select: {
          id: true,
          slug: true,
          nameEn: true,
          nameRu: true,
          nameUz: true,
        },
      }),
      this.prisma.university.findMany({
        select: {
          id: true,
          name: true,
          photoUrl: true,
          logoUrl: true,
          type: true,
          established: true,
          countryCode: true,
          isRecommended: true,
          canApplyWithoutLanguageCert: true,
          avgApplicationFee: true,
          applicationFeeCurrency: true,
          country: { select: { nameEn: true, nameRu: true, nameUz: true } },
          city: { select: { nameEn: true, nameRu: true, nameUz: true } },
          // The flags on the university drift; what is published counts.
          scholarships: {
            where: { isVisible: true },
            select: { isFullScholarship: true },
          },
          admissionRequirements: {
            select: {
              programLevel: true,
              minEducationLevel: true,
              minGpa: true,
              languageRequirements: true,
            },
          },
        },
      }),
      this.prisma.universityProgram.findMany({
        where: { isActive: true },
        select: {
          id: true,
          slug: true,
          title: true,
          universityId: true,
          studyLevel: true,
          facultyId: true,
          duration: true,
          tuitionFee: true,
          tuitionFeeType: true,
          tuitionFeeCurrency: true,
          scholarshipAppliedTutionFee: true,
          hasRollingIntakes: true,
          studyLanguage: { select: { nameEn: true } },
          intakes: {
            select: {
              intake: {
                select: { year: true, startMonth: true, deadline: true },
              },
            },
          },
          admissionRequirement: {
            select: {
              minEducationLevel: true,
              minGpa: true,
              gpaScale: true,
              minAge: true,
              maxAge: true,
              requiresInterview: true,
              requiresPortfolio: true,
              englishRequirementWaivable: true,
              languageTests: { select: { test: true, minTotal: true } },
              standardizedTests: {
                select: { test: true, minScore: true, status: true },
              },
              documents: { select: { kind: true, status: true } },
            },
          },
        },
      }),
    ]);

    const slugs = new Map(faculties.map((f) => [f.id, f.slug]));
    const general = new Map(
      universities.flatMap((u) =>
        u.admissionRequirements.map((r) => [`${u.id} ${r.programLevel}`, r]),
      ),
    );
    const byUniversity = new Map<string, ProgramFacts[]>();
    const perFaculty = new Map<string, number>();
    for (const row of programs) {
      const level = row.studyLevel as Level;
      if (contradicts(row.title, level)) continue;
      const toUsd = (price: Price | null) => {
        const rate = price && rates[price.currency];
        return rate ? price.amount / rate : null;
      };
      const price = yearlyPrice(row.tuitionFee, row);
      const reduced = yearlyPrice(row.scholarshipAppliedTutionFee, row);
      const language = row.studyLanguage?.nameEn ?? null;
      const facts: ProgramFacts = {
        id: row.id,
        slug: row.slug,
        title: row.title.trim(),
        universityId: row.universityId,
        level,
        facultyId: row.facultyId,
        field:
          (row.facultyId && slugs.get(row.facultyId)) ||
          fieldFromTitle(row.title),
        price,
        priceUsd: toUsd(price),
        reduced,
        reducedUsd: toUsd(reduced),
        years: row.duration,
        // "Еnglish" is stored with a Cyrillic first letter.
        otherLanguage: language && !/nglish/i.test(language) ? language : null,
        english: !!language && /nglish/i.test(language),
        rolling: row.hasRollingIntakes,
        starts: row.intakes
          .map(({ intake }) => ({
            term: termOf(intake.year, intake.startMonth),
            month: intake.startMonth,
            state: intakeState(intake, now),
          }))
          .filter(
            (start): start is ProgramFacts['starts'][number] =>
              start.state !== null,
          ),
        requirement: buildRequirement(
          level,
          row.admissionRequirement,
          general.get(`${row.universityId} ${level}`),
        ),
      };
      const list = byUniversity.get(row.universityId);
      if (list) list.push(facts);
      else byUniversity.set(row.universityId, [facts]);
      if (row.facultyId) {
        perFaculty.set(row.facultyId, (perFaculty.get(row.facultyId) ?? 0) + 1);
      }
    }

    const names = (row: {
      nameEn: string;
      nameRu: string;
      nameUz: string;
    }) => ({
      en: row.nameEn.trim(),
      ru: (row.nameRu || row.nameEn).trim(),
      uz: (row.nameUz || row.nameEn).trim(),
    });
    const facts = universities
      // A university without programs has nothing to apply for.
      .filter((u) => byUniversity.has(u.id))
      .map<UniversityFacts>((u) => ({
        id: u.id,
        name: u.name.trim(),
        photoUrl: u.photoUrl,
        logoUrl: u.logoUrl,
        countryCode: u.countryCode,
        country: names(u.country),
        city: names(u.city),
        type: u.type,
        established: u.established,
        isRecommended: u.isRecommended,
        hasScholarship: u.scholarships.length > 0,
        hasFullScholarship: u.scholarships.some((s) => s.isFullScholarship),
        noCertificate: u.canApplyWithoutLanguageCert,
        applicationFee: u.avgApplicationFee
          ? {
              amount: u.avgApplicationFee,
              currency: u.applicationFeeCurrency || 'USD',
            }
          : null,
        programs: byUniversity.get(u.id)!,
      }));

    const countries = new Map<number, Catalog['countries'][number]>();
    for (const { countryCode: code, country } of facts) {
      const known = countries.get(code);
      if (known) known.universities += 1;
      else countries.set(code, { code, name: country, universities: 1 });
    }

    this.logger.log(
      `Catalog for matching: ${facts.length} universities, ${programs.length} programs in ${
        Date.now() - started
      } ms`,
    );
    return {
      universities: facts,
      faculties: faculties
        .filter((f) => perFaculty.has(f.id))
        .map((f) => ({
          id: f.id,
          slug: f.slug,
          name: names(f),
          programs: perFaculty.get(f.id)!,
        })),
      countries: [...countries.values()].sort(
        (a, b) => b.universities - a.universities || a.code - b.code,
      ),
      programs: programs.length,
      builtAt: now,
    };
  }

  /** Units of each currency for one US dollar. */
  async rates(): Promise<Record<string, number>> {
    const snapshot = await this.prisma.exchangeRateSnapshot.findFirst({
      orderBy: { fetchedAt: 'desc' },
      select: { rates: true },
    });
    return {
      ...FALLBACK_RATES,
      ...((snapshot?.rates as Record<string, number> | undefined) ?? {}),
    };
  }
}

/**
 * What a year costs. Universities quote a year, a semester or the whole
 * program; a price of one cannot be held against the price of another.
 */
export function yearlyPrice(
  fee: number | null,
  program: {
    tuitionFeeType: string;
    tuitionFeeCurrency: string;
    duration: number | null;
  },
): Price | null {
  if (fee === null || !Number.isFinite(fee) || fee < MIN_REAL_FEE) return null;
  const years = program.duration ?? 1;
  const amount =
    program.tuitionFeeType === 'tuition_per_semester'
      ? fee * 2
      : program.tuitionFeeType === 'programm_fee' && years > 1
        ? fee / years
        : fee;
  return {
    amount: Math.round(amount),
    currency: program.tuitionFeeCurrency || 'USD',
  };
}

/** How a title begins when it names a degree. */
const TITLE_LEVELS: [RegExp, Level][] = [
  [/^(ph\.?\s?d\b|doctor of|doctorate)/i, 'PHD'],
  [/^(master|m\.?sc\b|mba\b)/i, 'MASTER'],
  [/^(bachelor|b\.?sc\b)/i, 'BACHELOR'],
];

/**
 * A "PhD in Management" filed under bachelor programs is a slip of the pen in
 * one of the two places. Nobody is sent there until it is put right.
 */
export function contradicts(title: string, level: Level): boolean {
  const named = TITLE_LEVELS.find(([pattern]) => pattern.test(title.trim()));
  // A foundation year is often named after the degree it leads to.
  return Boolean(
    named &&
      named[1] !== level &&
      (level === 'BACHELOR' || level === 'MASTER' || level === 'PHD'),
  );
}
