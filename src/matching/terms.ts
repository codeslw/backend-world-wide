import type { Term } from './answers';

/**
 * Studies begin in two waves a year: from August to November and from December
 * to May. Intakes are stored by month, people think in "autumn" and "spring".
 */

/** The term a month belongs to. December opens the spring term of the next year. */
export function termOf(year: number, month: number): Term {
  if (month === 12) return { year: year + 1, season: 'SPRING' };
  return { year, season: month <= 5 ? 'SPRING' : 'FALL' };
}

/** Terms in order, one apart. */
export const termIndex = ({ year, season }: Term) =>
  year * 2 + (season === 'FALL' ? 1 : 0);

/** The last day a term is still worth choosing: two months before its last starts. */
const CLOSES: Record<Term['season'], [month: number, day: number]> = {
  SPRING: [3, 1],
  FALL: [9, 1],
};

/** Whether somebody who starts preparing now can still make this term. */
export function isReachable(term: Term, now: Date): boolean {
  const [month, day] = CLOSES[term.season];
  return now < new Date(Date.UTC(term.year, month - 1, day));
}

/** The terms to choose from, the nearest first. */
export function upcomingTerms(now: Date, count = 4): Term[] {
  const terms: Term[] = [];
  for (let year = now.getUTCFullYear(); terms.length < count; year += 1) {
    for (const season of ['SPRING', 'FALL'] as const) {
      if (isReachable({ year, season }, now)) terms.push({ year, season });
    }
  }
  return terms.slice(0, count);
}

/** Deadlines lie two to four months before the start, hardly ever more than five. */
const LONGEST_LEAD_MONTHS = 5;

/**
 * Whether one can still apply for an intake: `open` before its deadline, and
 * `unclear` when the deadline is over but the start is far off, which is nearly
 * always a date nobody has updated. Null when the intake is gone.
 */
export function intakeState(
  intake: { year: number; startMonth: number; deadline: Date | null },
  now: Date,
): 'open' | 'unclear' | null {
  const start = new Date(Date.UTC(intake.year, intake.startMonth - 1, 1));
  if (start <= now) return null;
  if (intake.deadline && intake.deadline >= now) return 'open';
  const months =
    (start.getUTCFullYear() - now.getUTCFullYear()) * 12 +
    start.getUTCMonth() -
    now.getUTCMonth();
  return months >= LONGEST_LEAD_MONTHS ? 'unclear' : null;
}
