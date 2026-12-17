import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../db/prisma.service';
import { LEVELS, Level, PreferenceAnswers } from './answers';
import { MatchingCatalog } from './catalog.service';
import { findInsights } from './insights';
import {
  fieldSlugs,
  fits,
  FITS,
  isReady,
  matchAll,
  MatchResult,
  matchUniversity,
  orderPrograms,
  ProgramMatch,
  summarize,
  wantedLevel,
} from './match';
import { ProfileFacts, profileFacts, withProfile } from './profile-facts';
import { upcomingTerms } from './terms';
import {
  detailsView,
  Language,
  MatchList,
  matchView,
  programView,
} from './view';

/** Below this many, the closest others are shown as well. */
const ENOUGH = 6;
const CLOSEST = 12;

const programFits = ({ suitability: { percent } }: ProgramMatch) =>
  (percent ?? 100) >= FITS;

@Injectable()
export class MatchingService {
  constructor(
    private readonly catalog: MatchingCatalog,
    private readonly prisma: PrismaService,
  ) {}

  /** What there is to choose from in the quick form. */
  async options(language: Language) {
    const { universities, faculties, countries, programs } =
      await this.catalog.get();
    const none = () =>
      Object.fromEntries(LEVELS.map((level) => [level, 0])) as Record<
        Level,
        number
      >;
    const levels = none();
    const fields = new Map(faculties.map((f) => [f.slug, none()]));
    const places = new Map(countries.map((c) => [c.code, none()]));
    for (const university of universities) {
      const offered = new Set<Level>();
      for (const { level, field } of university.programs) {
        offered.add(level);
        const counts = field && fields.get(field);
        if (counts) counts[level] += 1;
      }
      for (const level of offered) {
        levels[level] += 1;
        places.get(university.countryCode)![level] += 1;
      }
    }
    return {
      universities: universities.length,
      programs,
      /** Universities with programs of a level. */
      levels,
      fields: faculties.map((f) => ({
        id: f.id,
        slug: f.slug,
        name: f.name[language],
        programs: fields.get(f.slug)!,
      })),
      countries: countries.map((c) => ({
        code: c.code,
        name: c.name[language],
        universities: places.get(c.code)!,
      })),
      terms: upcomingTerms(new Date()),
    };
  }

  /** How many suit so far, while the form is being filled in. */
  async preview(given: PreferenceAnswers, userId?: string) {
    const { answers, person, catalog, now } = await this.prepare(given, userId);
    const matches = matchAll(answers, catalog, now, person);
    const suitable = matches.filter(fits);
    // Next to each country: how many there suit, all other wishes considered.
    const byCountry: Record<number, number> = {};
    const anywhere = Array.isArray(answers.countries)
      ? matchAll({ ...answers, countries: 'any' }, catalog, now, person)
      : matches;
    for (const match of anywhere) {
      if (!fits(match)) continue;
      const code = match.university.countryCode;
      byCountry[code] = (byCountry[code] ?? 0) + 1;
    }
    return {
      level: wantedLevel(answers),
      total: matches.length,
      fits: suitable.length,
      ready: suitable.filter(isReady).length,
      byCountry,
    };
  }

  async list(
    given: PreferenceAnswers,
    language: Language,
    userId?: string,
  ): Promise<MatchList> {
    const { answers, person, catalog, now } = await this.prepare(given, userId);
    const matches = matchAll(answers, catalog, now, person);
    const suitable = matches.filter(fits);
    const others = matches.filter((match) => !fits(match));
    return {
      level: wantedLevel(answers),
      total: matches.length,
      fits: suitable.length,
      ready: suitable.filter(isReady).length,
      items: [
        ...suitable,
        ...others.slice(0, suitable.length < ENOUGH ? CLOSEST : 0),
      ].map((match) => matchView(match, language, programFits)),
      insights: findInsights(answers, matches, catalog, now, person),
    };
  }

  /** Both percentages of every university, for the cards in any list. */
  async scores(
    given: PreferenceAnswers,
    userId?: string,
  ): Promise<Record<string, [number | null, number | null]>> {
    const { answers, person, catalog, now } = await this.prepare(given, userId);
    return Object.fromEntries(
      matchAll(answers, catalog, now, person).map(({ university, best }) => [
        university.id,
        [best.suitability.percent, best.eligibility.percent],
      ]),
    );
  }

  /** University ids, the best first. */
  async order(given: PreferenceAnswers, userId?: string): Promise<string[]> {
    const { answers, person, catalog, now } = await this.prepare(given, userId);
    return matchAll(answers, catalog, now, person).map((m) => m.university.id);
  }

  /** The same for programs. */
  async programOrder(
    given: PreferenceAnswers,
    userId?: string,
  ): Promise<string[]> {
    const { answers, person, catalog, now } = await this.prepare(given, userId);
    return orderPrograms(matchAll(answers, catalog, now, person));
  }

  async university(
    id: string,
    given: PreferenceAnswers,
    language: Language,
    userId?: string,
  ) {
    const { answers, person, catalog, now } = await this.prepare(given, userId);
    const university = catalog.universities.find((u) => u.id === id);
    if (!university) throw new NotFoundException('University not found');
    const match = matchUniversity(
      answers,
      university,
      fieldSlugs(answers, catalog),
      now,
      person,
    );
    return {
      level: wantedLevel(answers),
      /** Null when the university has nothing at their level. */
      match: match && matchView(match, language, programFits),
      levels: LEVELS.filter((level) =>
        university.programs.some((program) => program.level === level),
      ),
      /** Both percentages of each program of the level. */
      programs: Object.fromEntries(
        (match?.programs ?? []).map(({ program, suitability, eligibility }) => [
          program.id,
          [suitability.percent, eligibility.percent],
        ]),
      ),
    };
  }

  /** Both percentages of the programs in a list, each at its own level. */
  async programScores(
    ids: string[],
    given: PreferenceAnswers,
    userId?: string,
  ): Promise<Record<string, [number | null, number | null]>> {
    const { answers, person, catalog, now } = await this.prepare(given, userId);
    const fields = fieldSlugs(answers, catalog);
    const wanted = new Set(ids);
    const scores: Record<string, [number | null, number | null]> = {};
    for (const university of catalog.universities) {
      for (const program of university.programs) {
        if (!wanted.has(program.id)) continue;
        const { best } = matchUniversity(
          answers,
          { ...university, programs: [program] },
          fields,
          now,
          person,
          program.level,
        )!;
        scores[program.id] = [
          best.suitability.percent,
          best.eligibility.percent,
        ];
      }
    }
    return scores;
  }

  /** One program in detail, by id or slug, whatever level they are looking for. */
  async program(idOrSlug: string, given: PreferenceAnswers, userId?: string) {
    const { answers, person, catalog, now } = await this.prepare(given, userId);
    for (const university of catalog.universities) {
      const program = university.programs.find(
        (p) => p.id === idOrSlug || p.slug === idOrSlug,
      );
      if (!program) continue;
      const match = matchUniversity(
        answers,
        { ...university, programs: [program] },
        fieldSlugs(answers, catalog),
        now,
        person,
        program.level,
      )!;
      return {
        wanted: wantedLevel(answers),
        level: program.level,
        program: programView(match.best),
        ...detailsView(match.best),
      };
    }
    throw new NotFoundException('Program not found');
  }

  /** Kept with the visitor for edu-crm. */
  async result(
    given: PreferenceAnswers,
    userId?: string,
  ): Promise<MatchResult> {
    const { answers, person, catalog, now } = await this.prepare(given, userId);
    return summarize(answers, matchAll(answers, catalog, now, person));
  }

  /** What a client's profile says already, to fill in the form with. */
  async facts(userId: string): Promise<ProfileFacts | null> {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      select: {
        dateOfBirth: true,
        passportCopyGuid: true,
        cvGuid: true,
        motivationLetterGuid: true,
        recommendationLetterGuids: true,
        educationHistory: {
          select: {
            degree: true,
            graduationYear: true,
            gpa: true,
            transcriptGuid: true,
            diplomaGuid: true,
          },
        },
        languageCertificates: {
          select: { testType: true, score: true, dateOfIssue: true },
        },
        standardizedTests: { select: { testType: true, score: true } },
      },
    });
    return profile && profileFacts(profile, new Date());
  }

  private async prepare(given: PreferenceAnswers, userId?: string) {
    const now = new Date();
    const [catalog, facts] = await Promise.all([
      this.catalog.get(),
      userId ? this.facts(userId) : null,
    ]);
    return {
      now,
      catalog,
      answers: facts ? withProfile(given, facts, now) : given,
      person: facts ? { birthDate: facts.birthDate } : undefined,
    };
  }
}
