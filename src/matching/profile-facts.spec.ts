import { ProfileRow, profileFacts, withProfile } from './profile-facts';

const NOW = new Date('2026-12-16T09:00:00Z');
const profile = (over: Partial<ProfileRow> = {}): ProfileRow => ({
  dateOfBirth: null,
  passportCopyGuid: null,
  cvGuid: null,
  motivationLetterGuid: null,
  recommendationLetterGuids: [],
  educationHistory: [],
  languageCertificates: [],
  standardizedTests: [],
  ...over,
});
const studies = (degree: any, graduationYear: number, gpa = 4.5) => ({
  degree,
  graduationYear,
  gpa,
  transcriptGuid: null,
  diplomaGuid: null,
});

describe('what a profile proves', () => {
  it('knows who still studies', () => {
    const education = (row: ReturnType<typeof studies>) =>
      profileFacts(profile({ educationHistory: [row] }), NOW).answers.education;
    expect(education(studies('HIGH_SCHOOL', 2026))).toBe('SCHOOL');
    expect(education(studies('HIGH_SCHOOL', 2027))).toBe('SCHOOL_STUDENT');
    expect(education(studies('BACHELOR', 2027))).toBe('BACHELOR_STUDENT');
    expect(education(studies('MASTER', 2028))).toBe('BACHELOR');
    expect(education(studies('PHD', 2020))).toBe('MASTER');
  });

  it('counts the highest degree and its grade', () => {
    const { answers } = profileFacts(
      profile({
        educationHistory: [
          studies('HIGH_SCHOOL', 2020, 5),
          studies('BACHELOR', 2024, 88),
        ],
      }),
      NOW,
    );
    expect(answers.education).toBe('BACHELOR');
    expect(answers.grade).toEqual({ value: 88, scale: 100 });
  });

  it('takes the best certificate that is still valid', () => {
    const { answers } = profileFacts(
      profile({
        languageCertificates: [
          {
            testType: 'IELTS',
            score: 7.5,
            dateOfIssue: new Date('2023-01-01'),
          },
          {
            testType: 'IELTS',
            score: 6.5,
            dateOfIssue: new Date('2026-03-01'),
          },
          { testType: 'TOEFL', score: 72, dateOfIssue: new Date('2026-03-01') },
          { testType: 'NONE', score: 0, dateOfIssue: new Date('2026-03-01') },
        ],
      }),
      NOW,
    );
    expect(answers.english).toEqual({
      test: 'IELTS',
      score: 6.5,
      takenOn: '2026-03',
    });
  });

  it('completes the answers without making them worse', () => {
    const facts = profileFacts(
      profile({
        cvGuid: 'x',
        educationHistory: [studies('HIGH_SCHOOL', 2024, 4)],
        languageCertificates: [
          { testType: 'IELTS', score: 6, dateOfIssue: new Date('2026-03-01') },
        ],
        standardizedTests: [{ testType: 'SAT', score: 1200 }],
      }),
      NOW,
    );
    const merged = withProfile(
      {
        education: 'BACHELOR_STUDENT',
        grade: { value: 4.8, scale: 5 },
        english: { level: 'C1' },
        exams: { SAT: 1350 },
        documents: ['PASSPORT'],
      },
      facts,
      NOW,
    );
    expect(merged).toMatchObject({
      education: 'BACHELOR_STUDENT',
      grade: { value: 4.8, scale: 5 },
      // A certificate beats a level one only claims.
      english: { test: 'IELTS', score: 6 },
      exams: { SAT: 1350 },
      documents: ['PASSPORT', 'CV'],
    });
    expect(withProfile({}, facts, NOW)).toMatchObject({
      education: 'SCHOOL',
      grade: { value: 4, scale: 5 },
    });
  });
});
