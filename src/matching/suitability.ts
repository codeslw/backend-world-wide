import type { PreferenceAnswers } from './answers';
import type { ProgramFacts, UniversityFacts } from './facts';
import { closeness } from './fields';
import { termIndex } from './terms';

/**
 * Suitability: how much of what a person asked for a program gives them.
 *
 * Only wishes they named count, so "I don't mind where" neither helps nor
 * hurts anybody. A wish that matters more weighs more. Missing one of the big
 * ones (the field, the country, a price far above the budget) keeps the whole
 * figure low however well the rest fits: cheap is no comfort in the wrong
 * country.
 */

export type WishKey = 'field' | 'country' | 'budget' | 'start' | 'scholarship';
export type WishNote =
  | 'exact'
  | 'related'
  | 'other'
  | 'within'
  | 'slightlyOver'
  | 'over'
  | 'unknown'
  | 'open'
  | 'confirm'
  | 'anotherTerm'
  | 'full'
  | 'partial'
  | 'none';

export interface Wish {
  key: WishKey;
  /** 0 to 1. */
  score: number;
  weight: number;
  note: WishNote;
}

const WEIGHTS: Record<WishKey, number> = {
  field: 30,
  country: 25,
  budget: 25,
  start: 10,
  scholarship: 10,
};
/** "Only with a scholarship" weighs more than "would be nice". */
const SCHOLARSHIP_MUST = 25;

/** The most a program can reach without one of the main wishes. */
const WITHOUT_FIELD = 35;
const WITHOUT_COUNTRY = 45;
const FAR_OVER_BUDGET = 50;
const WITHOUT_SCHOLARSHIP = 45;

export interface Suitability {
  /** 0 to 100; null when the person named no wish. */
  percent: number | null;
  wishes: Wish[];
}

/** Share of the budget a price may exceed, and what is left of the score then. */
function budgetScore(price: number, budget: number): [number, WishNote] {
  const over = price / budget - 1;
  if (over <= 0) return [1, 'within'];
  if (over <= 0.25) return [0.85 - over, 'slightlyOver'];
  return [Math.max(0, 0.6 - (over - 0.25) * 1.6), 'over'];
}

export function suitability(
  answers: PreferenceAnswers,
  program: ProgramFacts,
  university: UniversityFacts,
  /** Slugs of the chosen faculties. */
  chosenFields: string[],
): Suitability {
  const wishes: Wish[] = [];
  const add = (
    key: WishKey,
    score: number,
    note: WishNote,
    weight = WEIGHTS[key],
  ) => wishes.push({ key, score, note, weight });
  let ceiling = 100;

  if (chosenFields.length) {
    const field = program.field;
    const score = field
      ? Math.max(...chosenFields.map((slug) => closeness(slug, field)))
      : 0;
    add(
      'field',
      score,
      score === 1 ? 'exact' : score > 0 ? 'related' : 'other',
    );
    if (score < 0.3) ceiling = Math.min(ceiling, WITHOUT_FIELD);
  }

  if (Array.isArray(answers.countries)) {
    const chosen = answers.countries.includes(university.countryCode);
    add('country', chosen ? 1 : 0, chosen ? 'exact' : 'other');
    if (!chosen) ceiling = Math.min(ceiling, WITHOUT_COUNTRY);
  }

  if (typeof answers.budget === 'number') {
    if (program.priceUsd === null) {
      add('budget', 0.5, 'unknown');
    } else {
      // Somebody who looks for a scholarship compares the price with one.
      const price =
        answers.scholarship !== 'no' && program.reducedUsd !== null
          ? Math.min(program.reducedUsd, program.priceUsd)
          : program.priceUsd;
      const [score, note] = budgetScore(price, answers.budget);
      add('budget', score, note);
      if (price > answers.budget * 1.5) {
        ceiling = Math.min(ceiling, FAR_OVER_BUDGET);
      }
    }
  }

  if (typeof answers.start === 'object') {
    const wanted = termIndex(answers.start);
    const same = program.starts.filter((s) => termIndex(s.term) === wanted);
    if (same.some((s) => s.state === 'open') || program.rolling) {
      add('start', 1, 'open');
    } else if (same.length) {
      add('start', 0.8, 'confirm');
    } else if (program.starts.length) {
      const away = Math.min(
        ...program.starts.map((s) => Math.abs(termIndex(s.term) - wanted)),
      );
      add('start', away === 1 ? 0.5 : 0.25, 'anotherTerm');
    } else {
      add('start', 0.5, 'unknown');
    }
  }

  if (answers.scholarship === 'must' || answers.scholarship === 'nice') {
    const must = answers.scholarship === 'must';
    const weight = must ? SCHOLARSHIP_MUST : WEIGHTS.scholarship;
    if (university.hasFullScholarship) add('scholarship', 1, 'full', weight);
    else if (university.hasScholarship || program.reducedUsd !== null) {
      add('scholarship', must ? 0.75 : 1, 'partial', weight);
    } else {
      add('scholarship', 0, 'none', weight);
      if (must) ceiling = Math.min(ceiling, WITHOUT_SCHOLARSHIP);
    }
  }

  if (!wishes.length) return { percent: null, wishes };
  const total = wishes.reduce((sum, wish) => sum + wish.weight, 0);
  const reached = wishes.reduce((sum, w) => sum + w.weight * w.score, 0);
  return {
    percent: Math.round(Math.min(ceiling, (reached / total) * 100)),
    wishes,
  };
}
