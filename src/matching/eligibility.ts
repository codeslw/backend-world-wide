import type { StandardizedTestType } from '@prisma/client';
import type {
  Education,
  English,
  Exam,
  PreferenceAnswers,
  ReadyDocument,
} from './answers';
import type { ProgramFacts, UniversityFacts } from './facts';
import type { Diploma, Requirement, Source } from './requirements';
import {
  CEFR_BANDS,
  ComparedTest,
  exactBand,
  gradePercent,
  ieltsBand,
} from './scales';

/**
 * Eligibility: how much of what a program asks for a person already has.
 *
 * It is a share of requirements met, not a chance of being admitted. Only what
 * the person told us counts: a question without an answer is "unknown", lowers
 * nothing, and marks the figure as an estimate. The same goes for a requirement
 * the university has not published, where what is usual at the level stands in.
 */

export type CheckKey =
  | 'education'
  | 'grade'
  | 'english'
  | 'exam'
  | 'documents'
  | 'age';
export type CheckStatus = 'met' | 'close' | 'missing' | 'unknown';
export type CheckNote =
  /** The diploma comes before the studies begin. */
  | 'afterGraduation'
  /** Eleven years of school where twelve are asked for. */
  | 'twelveYears'
  | 'notNeeded'
  | 'waivable'
  /** Another test than the ones listed, worth as much. */
  | 'otherTest'
  | 'expired'
  /** Their level is enough, the certificate is missing. */
  | 'takeTest'
  | 'improve'
  /** Taught in another language: an English certificate is not the point. */
  | 'otherLanguage';

export interface Check {
  key: CheckKey;
  status: CheckStatus;
  /** 0 to 1, null while unknown. */
  score: number | null;
  weight: number;
  source: Source;
  note?: CheckNote;
  need?: {
    diploma?: Diploma;
    twelveYears?: boolean;
    grade?: { value: number; scale: number };
    /** The accepted tests, the student's own or IELTS first. */
    tests?: { test: ComparedTest | StandardizedTestType; min: number | null }[];
    language?: string;
    documents?: number;
    minAge?: number | null;
    maxAge?: number | null;
  };
  have?: {
    education?: Education;
    grade?: { value: number; scale: number };
    english?: English;
    exam?: { test: Exam; score: number };
    documents?: number;
  };
}

export interface Eligibility {
  /** 0 to 100; null while neither a grade nor a language level is known. */
  percent: number | null;
  /** Something is unknown, or a requirement is not published. */
  estimate: boolean;
  /**
   * `ready` when nothing is left to do, `close` with something small open,
   * `prepare` when there is work ahead. `unknown` until both the grade and the
   * language level are known: nobody is told they qualify on half the facts.
   */
  standing: 'ready' | 'close' | 'prepare' | 'unknown';
  checks: Check[];
}

const WEIGHTS: Record<CheckKey, number> = {
  education: 25,
  grade: 30,
  english: 35,
  exam: 15,
  documents: 5,
  age: 10,
};

/** Without the diploma a level builds on, nothing else matters yet. */
const WITHOUT_DIPLOMA = 15;
/** IELTS, TOEFL and the others are valid for two years. */
const CERTIFICATE_MONTHS = 24;

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

/** 1 school, 2 bachelor, 3 master; half a step for those on the way there. */
const REACHED: Record<Education, number> = {
  SCHOOL_STUDENT: 0.5,
  SCHOOL: 1,
  COLLEGE: 1,
  BACHELOR_STUDENT: 1.5,
  BACHELOR: 2,
  MASTER: 3,
};
const ASKED: Record<Diploma, number> = { SCHOOL: 1, BACHELOR: 2, MASTER: 3 };

function educationCheck(
  education: Education | undefined,
  { diploma, twelveYears, source }: Requirement['education'],
): Check {
  const base = {
    key: 'education' as const,
    weight: WEIGHTS.education,
    source,
    need: { diploma, twelveYears },
  };
  if (!education) return { ...base, status: 'unknown', score: null };
  const have = { education };
  const missing = ASKED[diploma] - REACHED[education];
  if (missing > 0.5) return { ...base, have, status: 'missing', score: 0 };
  // Eleven classes are one year short; a lyceum, a college or a year at a
  // university make up for it, as does a foundation year.
  const elevenYears = education === 'SCHOOL' || education === 'SCHOOL_STUDENT';
  if (diploma === 'SCHOOL' && twelveYears && elevenYears) {
    return { ...base, have, status: 'close', score: 0.5, note: 'twelveYears' };
  }
  if (missing > 0) {
    return { ...base, have, status: 'met', score: 1, note: 'afterGraduation' };
  }
  return { ...base, have, status: 'met', score: 1 };
}

function gradeCheck(
  grade: PreferenceAnswers['grade'],
  requirement: Requirement['grade'],
): Check | null {
  if (!requirement) return null;
  const { value, scale, percent, source } = requirement;
  const base = {
    key: 'grade' as const,
    weight: WEIGHTS.grade,
    source,
    need: { grade: { value, scale } },
  };
  if (!grade) return { ...base, status: 'unknown', score: null };
  const short = percent - gradePercent(grade);
  const have = { grade };
  if (short <= 0.5) return { ...base, have, status: 'met', score: 1 };
  return {
    ...base,
    have,
    // Half a point of a five-point grade is ten percent.
    status: short <= 10 ? 'close' : 'missing',
    score: clamp(1 - short * 0.045, 0.1, 0.95),
    note: 'improve',
  };
}

const monthsSince = (month: string, now: Date) => {
  const [year, number] = month.split('-').map(Number);
  return (now.getUTCFullYear() - year) * 12 + now.getUTCMonth() - (number - 1);
};

function englishCheck(
  english: English | undefined,
  program: ProgramFacts,
  university: UniversityFacts,
  now: Date,
): Check | null {
  const requirement = program.requirement.english;
  if (!requirement) return null;
  const base = {
    key: 'english' as const,
    weight: WEIGHTS.english,
    source: requirement.source,
  };
  if (program.otherLanguage) {
    // Usually learned in a preparatory year at the university itself.
    return {
      ...base,
      status: 'close',
      score: 0.5,
      note: 'otherLanguage',
      need: { language: program.otherLanguage },
      ...(english ? { have: { english } } : {}),
    };
  }

  const own = english && 'test' in english ? english.test : null;
  // Their own test first, then IELTS, which everybody knows.
  const tests = [...requirement.tests].sort(
    (a, b) =>
      Number(b.test === own) - Number(a.test === own) ||
      Number(b.test === 'IELTS') - Number(a.test === 'IELTS'),
  );
  const need = { tests };
  if (university.noCertificate) {
    return {
      ...base,
      need,
      ...(english ? { have: { english } } : {}),
      status: 'met',
      score: 1,
      note: 'notNeeded',
    };
  }
  if (!english) return { ...base, need, status: 'unknown', score: null };

  const check = { ...base, need, have: { english } };
  const softened = (
    score: number,
    status: CheckStatus,
    note: CheckNote,
  ): Check =>
    requirement.waivable && status !== 'met'
      ? {
          ...check,
          status: 'close',
          score: Math.max(score, 0.6),
          note: 'waivable',
        }
      : { ...check, status, score, note };

  const ielts = tests.find(({ test }) => test === 'IELTS');
  const asked = ielts
    ? ielts.min
    : Math.min(...tests.map(({ test, min }) => ieltsBand(test, min)));

  if ('test' in english) {
    const listed = tests.find(({ test }) => test === english.test);
    const enough = listed
      ? exactBand(english.test, english.score) >=
        exactBand(listed.test, listed.min)
      : ieltsBand(english.test, english.score) >= asked;
    if (enough) {
      if (
        english.expired ||
        (english.takenOn &&
          monthsSince(english.takenOn, now) > CERTIFICATE_MONTHS)
      ) {
        return softened(0.6, 'close', 'expired');
      }
      return listed
        ? { ...check, status: 'met', score: 1 }
        : { ...check, status: 'met', score: 0.95, note: 'otherTest' };
    }
    const short =
      (listed ? exactBand(listed.test, listed.min) : asked) -
      exactBand(english.test, english.score);
    return softened(
      clamp(0.95 - short * 0.6, 0.05, 0.9),
      short <= 0.5 ? 'close' : 'missing',
      'improve',
    );
  }

  const short = asked - CEFR_BANDS[english.level];
  // An estimate of one's own level is a promise, not a certificate.
  if (short <= 0) return softened(0.6, 'close', 'takeTest');
  return softened(clamp(0.5 - short * 0.2, 0.05, 0.45), 'missing', 'improve');
}

function examChecks(
  exams: PreferenceAnswers['exams'],
  groups: Requirement['exams'],
): Check[] {
  return groups.map((group) => {
    const base = {
      key: 'exam' as const,
      weight: WEIGHTS.exam,
      source: 'program' as const,
      need: { tests: group },
    };
    const taken = group.filter(({ test }) => exams?.[test as Exam]);
    // Nobody is asked whether they took the SAT, so silence says nothing.
    if (!taken.length) return { ...base, status: 'unknown', score: null };
    const best = taken
      .map(({ test, min }) => ({
        test: test as Exam,
        score: exams![test as Exam]!,
        share: min ? exams![test as Exam]! / min : 1,
      }))
      .sort((a, b) => b.share - a.share)[0];
    const have = { exam: { test: best.test, score: best.score } };
    if (best.share >= 1) return { ...base, have, status: 'met', score: 1 };
    return {
      ...base,
      have,
      status: best.share >= 0.93 ? 'close' : 'missing',
      score: clamp(1 - (1 - best.share) * 4, 0.1, 0.9),
      note: 'improve',
    };
  });
}

function documentsCheck(
  ready: ReadyDocument[] | undefined,
  education: Education | undefined,
  requirement: Requirement,
): Check | null {
  const asked = (
    [
      'PASSPORT',
      'DIPLOMA',
      'TRANSCRIPT',
      'CV',
      'MOTIVATION_LETTER',
      'RECOMMENDATION_LETTER',
    ] as const
  ).filter(
    (kind) =>
      requirement.documents.includes(kind) &&
      // Nobody has a diploma before they graduate.
      !(kind === 'DIPLOMA' && education && REACHED[education] % 1 !== 0),
  );
  if (!asked.length || !ready) return null;
  const have = asked.filter((kind) => ready.includes(kind)).length;
  const share = have / asked.length;
  return {
    key: 'documents',
    weight: WEIGHTS.documents,
    source: 'program',
    need: { documents: asked.length },
    have: { documents: have },
    status: share === 1 ? 'met' : share >= 0.5 ? 'close' : 'missing',
    score: share,
  };
}

function ageCheck(
  birthDate: Date | null | undefined,
  { minAge, maxAge }: Requirement,
  now: Date,
): Check | null {
  if (!birthDate || (!minAge && !maxAge)) return null;
  let age = now.getUTCFullYear() - birthDate.getUTCFullYear();
  const hadBirthday =
    now.getUTCMonth() > birthDate.getUTCMonth() ||
    (now.getUTCMonth() === birthDate.getUTCMonth() &&
      now.getUTCDate() >= birthDate.getUTCDate());
  if (!hadBirthday) age -= 1;
  const fits = (!minAge || age >= minAge) && (!maxAge || age <= maxAge);
  return {
    key: 'age',
    weight: WEIGHTS.age,
    source: 'program',
    need: { minAge, maxAge },
    status: fits ? 'met' : 'missing',
    score: fits ? 1 : 0,
  };
}

/** Known from an account only; the form does not ask for it. */
export interface PersonFacts {
  birthDate?: Date | null;
}

export function eligibility(
  answers: PreferenceAnswers,
  program: ProgramFacts,
  university: UniversityFacts,
  now: Date,
  person: PersonFacts = {},
): Eligibility {
  const { requirement, level } = program;
  // A language course takes everybody: that is what it is for.
  const open = level === 'LANGUAGE_COURSE';
  const checks = [
    educationCheck(answers.education, requirement.education),
    gradeCheck(answers.grade, open ? null : requirement.grade),
    open ? null : englishCheck(answers.english, program, university, now),
    ...(open ? [] : examChecks(answers.exams, requirement.exams)),
    documentsCheck(answers.documents, answers.education, requirement),
    ageCheck(person.birthDate, requirement, now),
  ].filter((check): check is Check => check !== null);

  const known = checks.filter((check) => check.score !== null);
  const says = (key: CheckKey) => known.some((check) => check.key === key);
  if (!open && !says('grade') && !says('english')) {
    return { percent: null, estimate: true, standing: 'unknown', checks };
  }

  const total = known.reduce((sum, check) => sum + check.weight, 0);
  const reached = known.reduce((sum, c) => sum + c.weight * c.score!, 0);
  const noDiploma = known.some(
    (check) => check.key === 'education' && check.status === 'missing',
  );
  const share = total ? Math.round((reached / total) * 100) : 0;
  const percent = noDiploma ? Math.min(share, WITHOUT_DIPLOMA) : share;

  const standing = (): Eligibility['standing'] => {
    if (noDiploma || percent < 60) return 'prepare';
    // Papers can be collected in a week: they decide nothing.
    const deciding = checks.filter((check) => check.key !== 'documents');
    const open = deciding.some(
      (check) =>
        check.status === 'missing' ||
        check.status === 'close' ||
        // "SAT 1200" that nobody asked them about is still to be done.
        (check.key === 'exam' && check.status === 'unknown'),
    );
    if (open) return 'close';
    return deciding.some((check) => check.status === 'unknown')
      ? 'unknown'
      : 'ready';
  };
  return {
    percent,
    estimate: checks.some(
      (check) =>
        check.key !== 'documents' &&
        (check.score === null || check.source === 'typical'),
    ),
    standing: standing(),
    checks,
  };
}
