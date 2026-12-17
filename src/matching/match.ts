import { hasWishes, Level, LEVELS_AFTER, PreferenceAnswers } from './answers';
import { CheckKey, eligibility, Eligibility, PersonFacts } from './eligibility';
import type { Catalog, ProgramFacts, UniversityFacts } from './facts';
import { suitability, Suitability } from './suitability';

/**
 * Universities for one person, the best first.
 *
 * Every program is judged on its own, because price, entry requirements and
 * start dates differ from program to program. A university gets the figures of
 * its best program, both from the same one: the two percentages always describe
 * something that person can really apply for.
 */

export interface ProgramMatch {
  program: ProgramFacts;
  suitability: Suitability;
  eligibility: Eligibility;
  /** What the order goes by. Never shown. */
  total: number;
}

export interface UniversityMatch {
  university: UniversityFacts;
  best: ProgramMatch;
  /** Every program of the level, the best first. */
  programs: ProgramMatch[];
  /** How many of them suit the person. */
  fitting: number;
  /** The university also prepares for this level in a foundation year. */
  foundation: boolean;
}

/** From here on a program gives a person what they asked for. */
export const FITS = 60;

const SUITS = 0.6;
const QUALIFIES = 0.4;
/** Counted for somebody whose grades we don't know: neither good nor bad. */
const UNKNOWN = 60;

function totalOf(wishes: number | null, requirements: number | null): number {
  const suits = wishes ?? 70;
  const qualifies = requirements ?? UNKNOWN;
  const total = suits * SUITS + qualifies * QUALIFIES;
  // A place that is out of reach for now is no recommendation.
  return qualifies < 35 ? total * 0.75 : total;
}

/** The level a person goes for; from their education when they did not say. */
export function wantedLevel(answers: PreferenceAnswers): Level {
  return (
    answers.level ??
    (answers.education ? LEVELS_AFTER[answers.education][0] : 'BACHELOR')
  );
}

/** The chosen faculties by slug, as programs name theirs. */
export function fieldSlugs(
  answers: PreferenceAnswers,
  catalog: Catalog,
): string[] {
  if (!Array.isArray(answers.fields)) return [];
  const ids = new Set(answers.fields);
  // A faculty that was removed since is simply no longer a wish.
  return catalog.faculties.filter((f) => ids.has(f.id)).map((f) => f.slug);
}

export function matchUniversity(
  answers: PreferenceAnswers,
  university: UniversityFacts,
  fields: string[],
  now: Date,
  person?: PersonFacts,
  level = wantedLevel(answers),
): UniversityMatch | null {
  const programs = university.programs
    .filter((program) => program.level === level)
    .map<ProgramMatch>((program) => {
      const suits = suitability(answers, program, university, fields);
      const qualifies = eligibility(answers, program, university, now, person);
      return {
        program,
        suitability: suits,
        eligibility: qualifies,
        total: totalOf(suits.percent, qualifies.percent),
      };
    })
    .sort(
      (a, b) =>
        b.total - a.total ||
        (a.program.priceUsd ?? Infinity) - (b.program.priceUsd ?? Infinity) ||
        a.program.title.localeCompare(b.program.title),
    );
  if (!programs.length) return null;
  return {
    university,
    best: programs[0],
    programs,
    fitting: programs.filter(
      ({ suitability: { percent } }) => (percent ?? 100) >= FITS,
    ).length,
    foundation:
      level === 'BACHELOR' &&
      university.programs.some((program) => program.level === 'FOUNDATION'),
  };
}

export function matchAll(
  answers: PreferenceAnswers,
  catalog: Catalog,
  now: Date,
  person?: PersonFacts,
): UniversityMatch[] {
  const fields = fieldSlugs(answers, catalog);
  const matches = catalog.universities
    .map((university) =>
      matchUniversity(answers, university, fields, now, person),
    )
    .filter((match): match is UniversityMatch => match !== null)
    .sort(
      (a, b) =>
        // Between equals the universities we work closest with come first, then
        // those with more to choose from.
        Math.round(b.best.total) - Math.round(a.best.total) ||
        Number(b.university.isRecommended) -
          Number(a.university.isRecommended) ||
        b.fitting - a.fitting ||
        a.university.name.localeCompare(b.university.name),
    );
  return spreadCountries(matches);
}

/** No more than this many of one country in a row, while others are as good. */
const IN_A_ROW = 3;
/** How much worse a university of another country may be to break the row. */
const TOLERANCE = 4;

/** Ten Polish universities in a row are one suggestion, not ten. */
function spreadCountries(matches: UniversityMatch[]): UniversityMatch[] {
  const waiting = [...matches];
  const order: UniversityMatch[] = [];
  while (waiting.length) {
    const row = order.slice(-IN_A_ROW).map((m) => m.university.countryCode);
    const stuck = row.length === IN_A_ROW && new Set(row).size === 1;
    let next = 0;
    if (stuck && waiting[0].university.countryCode === row[0]) {
      const other = waiting.findIndex(
        (match) =>
          match.university.countryCode !== row[0] &&
          match.best.total >= waiting[0].best.total - TOLERANCE,
      );
      if (other > 0) next = other;
    }
    order.push(...waiting.splice(next, 1));
  }
  return order;
}

/** What every further program of one university loses against the first of another. */
const NEXT_OF_SAME = 2;

/**
 * Program ids, the best first. A university with forty programs would fill the
 * first pages alone, so each further one of hers steps back a little.
 */
export const orderPrograms = (matches: UniversityMatch[]): string[] =>
  matches
    .flatMap(({ programs }) =>
      programs.map(({ program, total }, index) => ({
        id: program.id,
        place: total - index * NEXT_OF_SAME,
      })),
    )
    .sort((a, b) => b.place - a.place)
    .map(({ id }) => id);

export const fits = (match: UniversityMatch) =>
  (match.best.suitability.percent ?? 100) >= FITS;
export const isReady = (match: UniversityMatch) =>
  match.best.eligibility.standing === 'ready';

/** Kept with the visitor and sent to edu-crm. */
export interface MatchResult {
  level: Level;
  /** Universities that suit the person. Null without a single wish: then none is said to suit. */
  fits: number | null;
  /** Those of them (without a wish: of all) whose requirements the person meets. */
  ready: number;
  bestSuitability: number | null;
  bestEligibility: number | null;
  best: {
    universityId: string;
    suitability: number | null;
    eligibility: number | null;
  }[];
  /** What most often stands between the person and the universities they like. */
  gaps: CheckKey[];
}

export function summarize(
  answers: PreferenceAnswers,
  matches: UniversityMatch[],
): MatchResult {
  const suitable = matches.filter(fits);
  const top = (suitable.length ? suitable : matches).slice(0, 10);
  const counts = new Map<CheckKey, number>();
  for (const match of top) {
    for (const check of match.best.eligibility.checks) {
      if (check.status === 'missing' || check.status === 'close') {
        counts.set(check.key, (counts.get(check.key) ?? 0) + 1);
      }
    }
  }
  const known = top.filter((m) => m.best.eligibility.percent !== null);
  return {
    level: wantedLevel(answers),
    fits: hasWishes(answers) ? suitable.length : null,
    ready: suitable.filter(isReady).length,
    bestSuitability: top[0]?.best.suitability.percent ?? null,
    bestEligibility: known.length
      ? Math.max(...known.map((m) => m.best.eligibility.percent!))
      : null,
    best: top.slice(0, 5).map(({ university, best }) => ({
      universityId: university.id,
      suitability: best.suitability.percent,
      eligibility: best.eligibility.percent,
    })),
    gaps: [...counts]
      // Once or twice in ten is the program's habit, not the person's gap.
      .filter(([, count]) => count >= Math.max(1, top.length * 0.3))
      .sort((a, b) => b[1] - a[1])
      .map(([key]) => key),
  };
}
