import type { CefrLevel, EnglishTest, Grade } from './answers';

/**
 * Grades and test results on one scale each, so that a student's 4.2 out of 5
 * can be held against "3.0 out of 4" and a Duolingo 110 against "IELTS 6".
 */

/**
 * A grade as a percentage of Uzbekistan's five-point scale.
 *
 * A 5, 4 and 3 there are an A, B and C, so one point lies between them and the
 * four-point scale of the USA: 3.0 out of 4 is a "4", which is 80%.
 */
export function gradePercent({ value, scale }: Grade): number {
  switch (scale) {
    case 100:
      return value;
    case 5:
      return value * 20;
    case 4:
      return (value + 1) * 20;
  }
}

/** All tests a requirement can name; the form asks about the first five. */
export type ComparedTest = EnglishTest | 'TOEFL_PBT' | 'TOEIC';

/**
 * The lowest result of each test that equals an IELTS band, from the publishers:
 * - TOEFL iBT: ETS, "Compare scores", 2026
 * - PTE Academic: Pearson, concordance study of July 2025
 * - Duolingo English Test: Duolingo's score guide
 * - Cambridge: Cambridge English Scale
 * TOEFL PBT and TOEIC are no longer taken for admission; requirements still
 * name them, and these rows only keep such a requirement comparable.
 */
const BANDS: Record<
  Exclude<ComparedTest, 'IELTS'>,
  readonly [number, number][]
> = {
  TOEFL_IBT: [
    [12, 4],
    [24, 4.5],
    [34, 5],
    [58, 5.5],
    [72, 6],
    [86, 6.5],
    [95, 7],
    [107, 7.5],
    [114, 8],
    [118, 8.5],
    [120, 9],
  ],
  PTE: [
    [24, 4.5],
    [31, 5],
    [39, 5.5],
    [47, 6],
    [55, 6.5],
    [63, 7],
    [71, 7.5],
    [79, 8],
    [86, 8.5],
    [90, 9],
  ],
  DUOLINGO: [
    [65, 4.5],
    [80, 5],
    [95, 5.5],
    [105, 6],
    [120, 6.5],
    [130, 7],
    [140, 7.5],
    [150, 8],
    [160, 8.5],
  ],
  CAMBRIDGE: [
    [140, 4],
    [147, 4.5],
    [154, 5],
    [162, 5.5],
    [169, 6],
    [176, 6.5],
    [185, 7],
    [191, 7.5],
    [200, 8],
    [209, 8.5],
  ],
  TOEFL_PBT: [
    [433, 4.5],
    [477, 5],
    [513, 5.5],
    [550, 6],
    [577, 6.5],
    [600, 7],
    [625, 7.5],
  ],
  TOEIC: [
    [400, 4],
    [550, 5],
    [605, 5.5],
    [785, 6],
    [850, 6.5],
    [945, 7],
  ],
};

/** Below the first row of a table: somebody who took the test, and did badly. */
const LOWEST_BAND = 3;

/** Since January 2026 TOEFL reports 1 to 6 in half points; this is the old scale's lowest equal. */
const NEW_TOEFL: Record<number, number> = {
  1: 0,
  1.5: 12,
  2: 24,
  2.5: 34,
  3: 44,
  3.5: 58,
  4: 72,
  4.5: 86,
  5: 95,
  5.5: 107,
  6: 114,
};

export const isNewToefl = (score: number) => score <= 6;

/** The score on the test's main scale. */
export function plainScore(test: ComparedTest, score: number): number {
  return test === 'TOEFL_IBT' && isNewToefl(score)
    ? (NEW_TOEFL[Math.round(score * 2) / 2] ?? 0)
    : score;
}

/** The IELTS band a result equals, in half bands as IELTS gives them. */
export function ieltsBand(test: ComparedTest, score: number): number {
  if (test === 'IELTS') return score;
  const plain = plainScore(test, score);
  let band = LOWEST_BAND;
  for (const [lowest, equal] of BANDS[test]) if (plain >= lowest) band = equal;
  return band;
}

/** The same without the steps, to tell how far a result is from another. */
export function exactBand(test: ComparedTest, score: number): number {
  if (test === 'IELTS') return score;
  const plain = plainScore(test, score);
  const table = BANDS[test];
  if (plain <= table[0][0]) {
    return LOWEST_BAND + (table[0][1] - LOWEST_BAND) * (plain / table[0][0]);
  }
  for (let i = 1; i < table.length; i += 1) {
    const [from, low] = table[i - 1];
    const [to, high] = table[i];
    if (plain <= to) return low + ((high - low) * (plain - from)) / (to - from);
  }
  return table[table.length - 1][1];
}

/** What a level of the Common European Framework is worth in IELTS bands. */
export const CEFR_BANDS: Record<CefrLevel, number> = {
  A1: 2.5,
  A2: 3.5,
  B1: 4.5,
  B2: 6,
  C1: 7,
  C2: 8.5,
};

/** Lowest and highest result a test gives. Anything else is a typing mistake. */
const RANGES: Record<ComparedTest, [number, number]> = {
  IELTS: [1, 9],
  TOEFL_IBT: [1, 120],
  DUOLINGO: [10, 160],
  PTE: [10, 90],
  CAMBRIDGE: [80, 230],
  TOEFL_PBT: [310, 677],
  TOEIC: [10, 990],
};

export function isPossibleScore(test: ComparedTest, score: number): boolean {
  const [lowest, highest] = RANGES[test];
  if (!(score >= lowest && score <= highest)) return false;
  // Both scales go up in halves; nothing lies between the two of TOEFL.
  if (test === 'IELTS') return Number.isInteger(score * 2);
  if (test === 'TOEFL_IBT') {
    return isNewToefl(score)
      ? Number.isInteger(score * 2)
      : Number.isInteger(score);
  }
  return true;
}

/** A requirement below this is a placeholder or a mistake ("Duolingo 2", "IELTS -1"). */
const LOWEST_REQUIRED: Record<ComparedTest, number> = {
  IELTS: 3,
  TOEFL_IBT: 24,
  DUOLINGO: 60,
  PTE: 20,
  CAMBRIDGE: 120,
  TOEFL_PBT: 400,
  TOEIC: 300,
};

export const isRealRequirement = (test: ComparedTest, score: unknown) =>
  typeof score === 'number' &&
  score >= LOWEST_REQUIRED[test] &&
  score <= RANGES[test][1];

/**
 * Reads a minimum grade people typed: "60%", "60+", "3 out 4", "2.7 out of 4 /
 * Psychology 3.0". A bare number up to 5 is on the five-point scale. Null when
 * it says nothing usable ("1").
 */
export function parseGrade(text: string | null | undefined): Grade | null {
  if (!text) return null;
  const plain = text.replace(/,/g, '.').toLowerCase();
  const value = Number(plain.match(/\d+(\.\d+)?/)?.[0] ?? NaN);
  if (!Number.isFinite(value)) return null;
  const outOf = Number(
    plain.match(/(?:out(?:\s+of)?|\/|of)\s*(100|10|5|4)\b/)?.[1],
  );
  let grade: Grade;
  if (outOf === 10) grade = { value: value * 10, scale: 100 };
  else if (outOf === 4 || outOf === 5 || outOf === 100) {
    grade = { value, scale: outOf };
  } else if (plain.includes('%') || value > 5) grade = { value, scale: 100 };
  else grade = { value, scale: 5 };
  const percent = gradePercent(grade);
  return percent >= 40 && percent <= 100 && grade.value <= grade.scale
    ? grade
    : null;
}
