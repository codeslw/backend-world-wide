import type {
  DegreeType,
  DocumentRequirementKind,
  LanguageTestType,
  RequirementStatus,
  StandardizedTestType,
} from '@prisma/client';
import type { Grade, Level } from './answers';
import {
  ComparedTest,
  gradePercent,
  isRealRequirement,
  parseGrade,
} from './scales';

/**
 * What a program asks for, put together from what is known: its own entry
 * requirements first, then those its university gives for the study level, then
 * what is usual at that level. Each part remembers where it came from, so an
 * estimate is never shown as a published requirement.
 */

export type Source = 'program' | 'university' | 'typical';
export type Diploma = 'SCHOOL' | 'BACHELOR' | 'MASTER';

export interface EnglishRequirement {
  tests: { test: ComparedTest; min: number }[];
  /** The program may let it go, for example after earlier studies in English. */
  waivable: boolean;
  source: Source;
}

export interface Requirement {
  education: {
    diploma: Diploma;
    /** Twelve years of school, one more than in Uzbekistan. */
    twelveYears: boolean;
    source: Source;
  };
  grade: (Grade & { percent: number; source: Source }) | null;
  english: EnglishRequirement | null;
  /** One exam of each group is enough: SAT or ACT, GRE or GMAT. */
  exams: { test: StandardizedTestType; min: number | null }[][];
  documents: DocumentRequirementKind[];
  minAge: number | null;
  maxAge: number | null;
  interview: boolean;
  portfolio: boolean;
}

/** program_admission_requirements with its tests and documents. */
export interface ProgramRequirementRow {
  minEducationLevel: DegreeType | null;
  minGpa: number | null;
  gpaScale: number | null;
  minAge: number | null;
  maxAge: number | null;
  requiresInterview: boolean;
  requiresPortfolio: boolean;
  englishRequirementWaivable: boolean;
  languageTests: { test: LanguageTestType; minTotal: number | null }[];
  standardizedTests: {
    test: StandardizedTestType;
    minScore: number | null;
    status: RequirementStatus;
  }[];
  documents: { kind: DocumentRequirementKind; status: RequirementStatus }[];
}

/** admission_requirements: what a university asks at a study level, partly as text. */
export interface UniversityRequirementRow {
  minEducationLevel: string;
  minGpa: string;
  languageRequirements: unknown;
}

const USUAL_DIPLOMA: Record<Level, Diploma> = {
  FOUNDATION: 'SCHOOL',
  LANGUAGE_COURSE: 'SCHOOL',
  BACHELOR: 'SCHOOL',
  MASTER: 'BACHELOR',
  PHD: 'MASTER',
};

/**
 * What most universities in the catalog ask at a level (the median of those
 * that publish it, December 2026).
 */
const USUAL: Record<Level, { grade: number; ielts: number } | null> = {
  FOUNDATION: { grade: 50, ielts: 4.5 },
  LANGUAGE_COURSE: null,
  BACHELOR: { grade: 60, ielts: 6 },
  MASTER: { grade: 60, ielts: 6.5 },
  PHD: { grade: 70, ielts: 6.5 },
};

/** Papers every application needs, when a program does not list its own. */
const USUAL_DOCUMENTS: DocumentRequirementKind[] = [
  'PASSPORT',
  'DIPLOMA',
  'TRANSCRIPT',
];

const EXAM_GROUPS: StandardizedTestType[][] = [
  ['SAT', 'ACT'],
  ['GRE', 'GMAT', 'CAT'],
];

/** Reads "Bachelor's degree", "High School Diploma (12 years of education)". */
export function parseDiploma(
  text: string | null | undefined,
): { diploma: Diploma; twelveYears: boolean } | null {
  if (!text?.trim()) return null;
  const plain = text.toLowerCase();
  if (/master/.test(plain)) return { diploma: 'MASTER', twelveYears: false };
  if (/bachelor|undergraduate/.test(plain)) {
    return { diploma: 'BACHELOR', twelveYears: false };
  }
  if (/school|secondary|a-level|\bib\b|foundation|years/.test(plain)) {
    // A-levels and the IB diploma are a twelfth and thirteenth year of study.
    const twelveYears =
      /\b12\b/.test(plain) ||
      (/a-level|\bib\b/.test(plain) && !/11/.test(plain));
    return { diploma: 'SCHOOL', twelveYears };
  }
  return null;
}

const LEGACY_TESTS: Record<string, ComparedTest> = {
  ielts: 'IELTS',
  toefl: 'TOEFL_IBT',
  duolingo: 'DUOLINGO',
};

/** Reads `{ ielts: { total: 6 }, toefl: { total: 72 }, ... }`. */
function legacyEnglish(value: unknown): EnglishRequirement['tests'] {
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value as Record<string, { total?: unknown } | null>)
    .filter(
      ([name, row]) =>
        LEGACY_TESTS[name] && isRealRequirement(LEGACY_TESTS[name], row?.total),
    )
    .map(([name, row]) => ({
      test: LEGACY_TESTS[name],
      min: row!.total as number,
    }));
}

const DIPLOMAS: Partial<Record<DegreeType, Diploma>> = {
  HIGH_SCHOOL: 'SCHOOL',
  BACHELOR: 'BACHELOR',
  MASTER: 'MASTER',
};

export function buildRequirement(
  level: Level,
  program: ProgramRequirementRow | null | undefined,
  university: UniversityRequirementRow | null | undefined,
): Requirement {
  const usual = USUAL[level];

  const own = program?.minEducationLevel
    ? DIPLOMAS[program.minEducationLevel]
    : undefined;
  const general = parseDiploma(university?.minEducationLevel);
  const education: Requirement['education'] = own
    ? {
        diploma: own,
        // The program's own field cannot say "12 years"; the university's text can.
        twelveYears: own === 'SCHOOL' && general?.twelveYears === true,
        source: 'program',
      }
    : general
      ? { ...general, source: 'university' }
      : {
          diploma: USUAL_DIPLOMA[level],
          twelveYears: false,
          source: 'typical',
        };

  return {
    education,
    grade: gradeOf(program, university, usual?.grade),
    english: englishOf(program, university, usual?.ielts),
    exams: EXAM_GROUPS.map((group) =>
      (program?.standardizedTests ?? [])
        .filter((row) => row.status === 'REQUIRED' && group.includes(row.test))
        .map((row) => ({ test: row.test, min: row.minScore })),
    ).filter((group) => group.length > 0),
    documents: program?.documents.length
      ? program.documents
          .filter((row) => row.status === 'REQUIRED')
          .map((row) => row.kind)
      : USUAL_DOCUMENTS,
    minAge: program?.minAge ?? null,
    maxAge: program?.maxAge ?? null,
    interview: Boolean(program?.requiresInterview),
    portfolio: Boolean(program?.requiresPortfolio),
  };
}

function gradeOf(
  program: ProgramRequirementRow | null | undefined,
  university: UniversityRequirementRow | null | undefined,
  usual: number | undefined,
): Requirement['grade'] {
  if (program?.minGpa) {
    const scale = program.gpaScale ?? 4;
    const grade: Grade =
      scale === 4 || scale === 5 || scale === 100
        ? { value: program.minGpa, scale }
        : { value: (program.minGpa / scale) * 100, scale: 100 };
    if (grade.value > 0 && grade.value <= grade.scale) {
      return { ...grade, percent: gradePercent(grade), source: 'program' };
    }
  }
  const general = parseGrade(university?.minGpa);
  if (general) {
    return { ...general, percent: gradePercent(general), source: 'university' };
  }
  return usual === undefined
    ? null
    : { value: usual, scale: 100, percent: usual, source: 'typical' };
}

function englishOf(
  program: ProgramRequirementRow | null | undefined,
  university: UniversityRequirementRow | null | undefined,
  usual: number | undefined,
): EnglishRequirement | null {
  const waivable = Boolean(program?.englishRequirementWaivable);
  const own = (program?.languageTests ?? [])
    .filter((row) => isRealRequirement(row.test, row.minTotal))
    .map((row) => ({ test: row.test as ComparedTest, min: row.minTotal! }));
  if (own.length) return { tests: own, waivable, source: 'program' };
  const general = legacyEnglish(university?.languageRequirements);
  if (general.length) return { tests: general, waivable, source: 'university' };
  return usual === undefined
    ? null
    : { tests: [{ test: 'IELTS', min: usual }], waivable, source: 'typical' };
}
