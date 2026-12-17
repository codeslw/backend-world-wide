import type { PreferenceAnswers } from './answers';
import type { PersonFacts } from './eligibility';
import type { Catalog } from './facts';
import { fits, isReady, matchAll, UniversityMatch } from './match';
import { CEFR_BANDS, ieltsBand } from './scales';

/**
 * "With IELTS 6.5 fourteen more universities open up": what one change would
 * bring, found by matching again with it made.
 */
export type Insight =
  | { kind: 'english'; band: number; gain: number }
  | { kind: 'budget'; budget: number; gain: number }
  | { kind: 'country'; countryCode: number; gain: number };

const GOAL_BANDS = [5.5, 6, 6.5, 7];
/** A little further than the budget, as the form's own steps go. */
const BUDGET_STEPS = [3000, 6000, 10000, 15000, 20000, 30000, 40000];
/** The first step that brings most of what the biggest would. */
const ENOUGH = 0.7;

function firstWorthIt<T extends { gain: number }>(steps: T[]): T | null {
  const most = Math.max(0, ...steps.map((step) => step.gain));
  return most ? steps.find((step) => step.gain >= most * ENOUGH)! : null;
}

export function findInsights(
  answers: PreferenceAnswers,
  matches: UniversityMatch[],
  catalog: Catalog,
  now: Date,
  person?: PersonFacts,
): Insight[] {
  const again = (changed: Partial<PreferenceAnswers>) =>
    matchAll({ ...answers, ...changed }, catalog, now, person);
  const insights: Insight[] = [];

  const { english, budget, countries } = answers;
  if (english) {
    const ready = matches.filter((m) => fits(m) && isReady(m)).length;
    const own =
      'test' in english
        ? ieltsBand(english.test, english.score)
        : // Without a certificate even their present level would open doors.
          CEFR_BANDS[english.level] - 0.5;
    const step = firstWorthIt(
      GOAL_BANDS.filter((band) => band > own).map((band) => ({
        kind: 'english' as const,
        band,
        gain:
          again({ english: { test: 'IELTS', score: band } }).filter(
            (m) => fits(m) && isReady(m),
          ).length - ready,
      })),
    );
    if (step) insights.push(step);
  }

  const suitable = matches.filter(fits).length;
  if (typeof budget === 'number') {
    const step = firstWorthIt(
      BUDGET_STEPS.filter((next) => next > budget && next <= budget * 2.5).map(
        (next) => ({
          kind: 'budget' as const,
          budget: next,
          gain: again({ budget: next }).filter(fits).length - suitable,
        }),
      ),
    );
    if (step) insights.push(step);
  }

  if (Array.isArray(countries)) {
    const everywhere = again({ countries: 'any' }).filter(fits);
    const gains = new Map<number, number>();
    for (const { university } of everywhere) {
      if (countries.includes(university.countryCode)) continue;
      const code = university.countryCode;
      gains.set(code, (gains.get(code) ?? 0) + 1);
    }
    const [best] = [...gains].sort((a, b) => b[1] - a[1]);
    if (best) {
      insights.push({ kind: 'country', countryCode: best[0], gain: best[1] });
    }
  }
  return insights;
}
