import { BadRequestException } from '@nestjs/common';
import { DocumentRequirementKind } from '@prisma/client';
import { isPossibleScore } from './scales';

/**
 * What a person told us in the quick form: what they want and what they bring.
 *
 * A key that is missing is a question without an answer. That is not the same
 * as 'any' ("I don't mind"), which is an answer: the question is then not asked
 * again and does not count in the matching.
 */

export const EDUCATIONS = [
  'SCHOOL_STUDENT',
  'SCHOOL',
  'COLLEGE',
  'BACHELOR_STUDENT',
  'BACHELOR',
  'MASTER',
] as const;
export type Education = (typeof EDUCATIONS)[number];

export const LEVELS = [
  'BACHELOR',
  'MASTER',
  'PHD',
  'FOUNDATION',
  'LANGUAGE_COURSE',
] as const;
export type Level = (typeof LEVELS)[number];

/** What somebody can apply for from where they are now, the usual step first. */
export const LEVELS_AFTER: Record<Education, readonly Level[]> = {
  SCHOOL_STUDENT: ['BACHELOR', 'FOUNDATION', 'LANGUAGE_COURSE'],
  SCHOOL: ['BACHELOR', 'FOUNDATION', 'LANGUAGE_COURSE'],
  COLLEGE: ['BACHELOR', 'FOUNDATION', 'LANGUAGE_COURSE'],
  BACHELOR_STUDENT: ['MASTER', 'BACHELOR', 'LANGUAGE_COURSE'],
  BACHELOR: ['MASTER', 'BACHELOR', 'LANGUAGE_COURSE'],
  MASTER: ['PHD', 'MASTER', 'LANGUAGE_COURSE'],
};

export const SCHOLARSHIP_WISHES = ['must', 'nice', 'no'] as const;
export type ScholarshipWish = (typeof SCHOLARSHIP_WISHES)[number];

export const SEASONS = ['SPRING', 'FALL'] as const;
export interface Term {
  year: number;
  season: (typeof SEASONS)[number];
}

export const GRADE_SCALES = [5, 100, 4] as const;
export interface Grade {
  value: number;
  scale: (typeof GRADE_SCALES)[number];
}

/** International certificates the form asks about. */
export const ENGLISH_TESTS = [
  'IELTS',
  'TOEFL_IBT',
  'DUOLINGO',
  'PTE',
  'CAMBRIDGE',
] as const;
export type EnglishTest = (typeof ENGLISH_TESTS)[number];

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];

export type English =
  | {
      test: EnglishTest;
      score: number;
      /** YYYY-MM, known from a profile. */
      takenOn?: string;
      /** The form only asks whether it is more than two years old. */
      expired?: boolean;
    }
  /** No international certificate yet: their own estimate, or Uzbekistan's national one. */
  | { level: CefrLevel; national?: boolean };

export const EXAMS = ['SAT', 'ACT', 'GRE', 'GMAT'] as const;
export type Exam = (typeof EXAMS)[number];
const EXAM_RANGES: Record<Exam, [number, number]> = {
  SAT: [400, 1600],
  ACT: [1, 36],
  GRE: [260, 340],
  GMAT: [200, 805],
};

/** Papers the form asks about; the rest is settled with an adviser. */
export const READY_DOCUMENTS = [
  'PASSPORT',
  'DIPLOMA',
  'TRANSCRIPT',
  'CV',
  'MOTIVATION_LETTER',
  'RECOMMENDATION_LETTER',
] as const satisfies readonly DocumentRequirementKind[];
export type ReadyDocument = (typeof READY_DOCUMENTS)[number];

export interface PreferenceAnswers {
  education?: Education;
  level?: Level;
  /** Faculty ids. */
  fields?: string[] | 'any';
  /** Country codes. */
  countries?: number[] | 'any';
  /** The most they would pay for a year of tuition, in US dollars. */
  budget?: number | 'any';
  scholarship?: ScholarshipWish;
  start?: Term | 'any';
  grade?: Grade;
  english?: English;
  exams?: Partial<Record<Exam, number>>;
  documents?: ReadyDocument[];
}

export const MAX_FIELDS = 5;
export const MAX_COUNTRIES = 10;

type Raw = Record<string, unknown>;
const isRecord = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const oneOf = <T>(list: readonly T[], value: unknown): value is T =>
  list.includes(value as T);
const ID = /^[0-9a-zA-Z-]{1,64}$/;

/** Reads one answer. Returns undefined when the value makes no sense. */
const READERS: {
  [K in keyof Required<PreferenceAnswers>]: (
    value: unknown,
  ) => PreferenceAnswers[K] | undefined;
} = {
  education: (v) => (oneOf(EDUCATIONS, v) ? v : undefined),
  level: (v) => (oneOf(LEVELS, v) ? v : undefined),
  fields: (v) => {
    if (v === 'any') return v;
    if (!Array.isArray(v) || !v.length || v.length > MAX_FIELDS) return;
    return v.every((id) => typeof id === 'string' && ID.test(id))
      ? [...new Set(v as string[])]
      : undefined;
  },
  countries: (v) => {
    if (v === 'any') return v;
    if (!Array.isArray(v) || !v.length || v.length > MAX_COUNTRIES) return;
    return v.every((code) => Number.isInteger(code) && code > 0)
      ? [...new Set(v as number[])]
      : undefined;
  },
  budget: (v) =>
    v === 'any' || (typeof v === 'number' && v >= 500 && v <= 200_000)
      ? (v as number | 'any')
      : undefined,
  scholarship: (v) => (oneOf(SCHOLARSHIP_WISHES, v) ? v : undefined),
  start: (v) => {
    if (v === 'any') return v;
    if (!isRecord(v) || !oneOf(SEASONS, v.season)) return;
    const year = v.year as number;
    return Number.isInteger(year) && year >= 2020 && year <= 2100
      ? { year, season: v.season }
      : undefined;
  },
  grade: (v) => {
    if (!isRecord(v) || !oneOf(GRADE_SCALES, v.scale)) return;
    const value = v.value as number;
    return typeof value === 'number' && value > 0 && value <= v.scale
      ? { value, scale: v.scale }
      : undefined;
  },
  english: (v) => {
    if (!isRecord(v)) return;
    if (oneOf(ENGLISH_TESTS, v.test)) {
      if (typeof v.score !== 'number' || !isPossibleScore(v.test, v.score)) {
        return;
      }
      const taken = v.takenOn;
      if (taken !== undefined && !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(taken)))
        return;
      return {
        test: v.test,
        score: v.score,
        ...(taken ? { takenOn: String(taken) } : {}),
        ...(v.expired === true ? { expired: true } : {}),
      };
    }
    return oneOf(CEFR_LEVELS, v.level)
      ? { level: v.level, ...(v.national === true ? { national: true } : {}) }
      : undefined;
  },
  exams: (v) => {
    if (!isRecord(v)) return;
    const out: Partial<Record<Exam, number>> = {};
    for (const [name, score] of Object.entries(v)) {
      if (!oneOf(EXAMS, name) || typeof score !== 'number') return;
      const [lowest, highest] = EXAM_RANGES[name];
      if (score < lowest || score > highest) return;
      out[name] = score;
    }
    return out;
  },
  documents: (v) =>
    Array.isArray(v) && v.every((kind) => oneOf(READY_DOCUMENTS, kind))
      ? [...new Set(v as ReadyDocument[])]
      : undefined,
};

/**
 * Checks answers that came from a browser. Keys it does not know are left out
 * (an older or newer site); a value that cannot be right is refused, with the
 * name of the question.
 */
export function readAnswers(raw: unknown): PreferenceAnswers {
  if (!isRecord(raw)) {
    throw new BadRequestException('answers must be an object');
  }
  const answers: Raw = {};
  const wrong: string[] = [];
  for (const key of Object.keys(READERS) as (keyof PreferenceAnswers)[]) {
    if (raw[key] === undefined || raw[key] === null) continue;
    const value = READERS[key](raw[key]);
    if (value === undefined) wrong.push(key);
    else answers[key] = value;
  }
  if (wrong.length) {
    throw new BadRequestException({
      statusCode: 400,
      message: `Cannot read the answer to: ${wrong.join(', ')}`,
      error: 'Bad Request',
      details: { answers: wrong },
    });
  }
  return answers as PreferenceAnswers;
}

/** Answers from our own database: whatever no longer fits is left out. */
export function storedAnswers(raw: unknown): PreferenceAnswers {
  if (!isRecord(raw)) return {};
  const answers: Raw = {};
  for (const key of Object.keys(READERS) as (keyof PreferenceAnswers)[]) {
    if (raw[key] === undefined || raw[key] === null) continue;
    const value = READERS[key](raw[key]);
    if (value !== undefined) answers[key] = value;
  }
  return answers as PreferenceAnswers;
}

/** Whether there is anything in the answers to look for universities with. */
export function hasWishes(answers: PreferenceAnswers): boolean {
  return (
    Array.isArray(answers.fields) ||
    Array.isArray(answers.countries) ||
    typeof answers.budget === 'number' ||
    answers.scholarship === 'must' ||
    answers.scholarship === 'nice' ||
    typeof answers.start === 'object'
  );
}
