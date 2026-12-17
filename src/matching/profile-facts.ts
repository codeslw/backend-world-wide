import type {
  DegreeType,
  LanguageTest,
  StandardizedTestType,
} from '@prisma/client';
import type {
  Education,
  English,
  Exam,
  PreferenceAnswers,
  ReadyDocument,
} from './answers';
import { EXAMS } from './answers';
import type { PersonFacts } from './eligibility';
import { CEFR_BANDS, ComparedTest, exactBand, isPossibleScore } from './scales';

/**
 * What a client's profile already proves. It completes their answers in the
 * quick form, so a certificate added to the profile counts at once and nobody
 * types the same thing twice.
 */

export interface ProfileRow {
  dateOfBirth: Date | null;
  passportCopyGuid: string | null;
  cvGuid: string | null;
  motivationLetterGuid: string | null;
  recommendationLetterGuids: string[];
  educationHistory: {
    degree: DegreeType;
    graduationYear: number;
    gpa: number | null;
    transcriptGuid: string | null;
    diplomaGuid: string | null;
  }[];
  languageCertificates: {
    testType: LanguageTest;
    score: number;
    dateOfIssue: Date;
  }[];
  standardizedTests: { testType: StandardizedTestType; score: number }[];
}

export interface ProfileFacts extends PersonFacts {
  answers: PreferenceAnswers;
}

/** Highest degree first. The second value is for somebody who still studies for it. */
const DEGREES: [DegreeType, Education, Education][] = [
  ['PHD', 'MASTER', 'MASTER'],
  ['MASTER', 'MASTER', 'BACHELOR'],
  ['BACHELOR', 'BACHELOR', 'BACHELOR_STUDENT'],
  ['HIGH_SCHOOL', 'SCHOOL', 'SCHOOL_STUDENT'],
];

const TESTS: Partial<Record<LanguageTest, ComparedTest>> = {
  IELTS: 'IELTS',
  TOEFL: 'TOEFL_IBT',
  DUOLINGO: 'DUOLINGO',
};

export function profileFacts(profile: ProfileRow, now: Date): ProfileFacts {
  const answers: PreferenceAnswers = {};

  for (const [degree, finished, studying] of DEGREES) {
    const row = profile.educationHistory.find((e) => e.degree === degree);
    if (!row) continue;
    // Schools and universities finish in June.
    const done = new Date(Date.UTC(row.graduationYear, 5, 30)) <= now;
    answers.education = done ? finished : studying;
    // The form has no scale next to the grade: up to 5 it is the local one.
    if (row.gpa && row.gpa > 0 && row.gpa <= 100) {
      answers.grade = { value: row.gpa, scale: row.gpa <= 5 ? 5 : 100 };
    }
    break;
  }

  for (const row of profile.languageCertificates) {
    const test = TESTS[row.testType];
    if (!test || !isPossibleScore(test, row.score)) continue;
    answers.english = betterEnglish(
      answers.english,
      {
        test: test as 'IELTS' | 'TOEFL_IBT' | 'DUOLINGO',
        score: row.score,
        takenOn: row.dateOfIssue.toISOString().slice(0, 7),
      },
      now,
    );
  }

  for (const { testType, score } of profile.standardizedTests) {
    if (!(EXAMS as readonly string[]).includes(testType)) continue;
    const exam = testType as Exam;
    answers.exams = {
      ...answers.exams,
      [exam]: Math.max(score, answers.exams?.[exam] ?? 0),
    };
  }

  const documents: [ReadyDocument, unknown][] = [
    ['PASSPORT', profile.passportCopyGuid],
    ['DIPLOMA', profile.educationHistory.some((e) => e.diplomaGuid)],
    ['TRANSCRIPT', profile.educationHistory.some((e) => e.transcriptGuid)],
    ['CV', profile.cvGuid],
    ['MOTIVATION_LETTER', profile.motivationLetterGuid],
    ['RECOMMENDATION_LETTER', profile.recommendationLetterGuids.length],
  ];
  const ready = documents.filter(([, file]) => file).map(([kind]) => kind);
  if (ready.length) answers.documents = ready;

  return { answers, birthDate: profile.dateOfBirth };
}

const STEPS: Education[] = [
  'SCHOOL_STUDENT',
  'SCHOOL',
  'COLLEGE',
  'BACHELOR_STUDENT',
  'BACHELOR',
  'MASTER',
];

/** Their answers, completed and corrected by what the profile proves. */
export function withProfile(
  answers: PreferenceAnswers,
  facts: ProfileFacts,
  now: Date,
): PreferenceAnswers {
  const { education, grade, english, exams, documents } = facts.answers;
  const merged: PreferenceAnswers = { ...answers };
  if (
    education &&
    STEPS.indexOf(education) >
      (answers.education ? STEPS.indexOf(answers.education) : -1)
  ) {
    merged.education = education;
  }
  merged.grade ??= grade;
  merged.english = betterEnglish(answers.english, english, now);
  if (exams) {
    merged.exams = { ...answers.exams };
    for (const exam of EXAMS) {
      const best = Math.max(exams[exam] ?? 0, answers.exams?.[exam] ?? 0);
      if (best) merged.exams[exam] = best;
    }
  }
  if (documents) {
    merged.documents = [
      ...new Set([...(answers.documents ?? []), ...documents]),
    ];
  }
  return merged;
}

/** A valid certificate beats one that has run out and a level one only claims. */
function betterEnglish(
  a: English | undefined,
  b: English | undefined,
  now: Date,
): English | undefined {
  if (!a || !b) return a ?? b;
  const worth = (english: English): [number, number] =>
    'test' in english
      ? [
          !english.expired && isValid(english.takenOn, now) ? 2 : 1,
          exactBand(english.test, english.score),
        ]
      : [0, CEFR_BANDS[english.level]];
  const [first, second] = [worth(a), worth(b)];
  return second[0] > first[0] ||
    (second[0] === first[0] && second[1] > first[1])
    ? b
    : a;
}

function isValid(takenOn: string | undefined, now: Date): boolean {
  if (!takenOn) return true;
  const until = new Date(`${takenOn}-01T00:00:00Z`);
  until.setUTCMonth(until.getUTCMonth() + 25);
  return until > now;
}
