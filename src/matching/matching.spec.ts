import { readAnswers, storedAnswers, hasWishes } from './answers';
import { contradicts, yearlyPrice } from './catalog.service';
import { eligibility } from './eligibility';
import type { Catalog, ProgramFacts, UniversityFacts } from './facts';
import { closeness, fieldFromTitle } from './fields';
import { findInsights } from './insights';
import {
  fits,
  isReady,
  matchAll,
  matchUniversity,
  orderPrograms,
  summarize,
} from './match';
import { buildRequirement, parseDiploma } from './requirements';
import {
  exactBand,
  gradePercent,
  ieltsBand,
  isPossibleScore,
  parseGrade,
} from './scales';
import { suitability } from './suitability';
import { intakeState, isReachable, termOf, upcomingTerms } from './terms';

const NOW = new Date('2026-12-16T09:00:00Z');
const IT = 'f-it';
const BUSINESS = 'f-business';

const program = (over: Partial<ProgramFacts> = {}): ProgramFacts => ({
  id: 'p',
  slug: 'p',
  title: 'Computer Science',
  universityId: 'u',
  level: 'BACHELOR',
  field: 'computer-science-it',
  facultyId: IT,
  price: { amount: 4000, currency: 'USD' },
  priceUsd: 4000,
  reduced: null,
  reducedUsd: null,
  years: 3,
  otherLanguage: null,
  rolling: false,
  starts: [{ term: { year: 2027, season: 'FALL' }, month: 9, state: 'open' }],
  requirement: buildRequirement('BACHELOR', null, {
    minEducationLevel: 'High School Diploma (11 years of education)',
    minGpa: '60%',
    languageRequirements: { ielts: { total: 6 }, toefl: { total: 72 } },
  }),
  ...over,
});

const university = (
  id: string,
  over: Partial<UniversityFacts> = {},
): UniversityFacts => ({
  id,
  name: id,
  photoUrl: null,
  logoUrl: null,
  countryCode: 616,
  country: { en: 'Poland', ru: 'Польша', uz: 'Polsha' },
  city: { en: 'Warsaw', ru: 'Варшава', uz: 'Varshava' },
  type: 'PUBLIC',
  established: 1900,
  isRecommended: false,
  hasScholarship: false,
  hasFullScholarship: false,
  noCertificate: false,
  applicationFee: null,
  programs: [program({ id: `${id}-p`, universityId: id })],
  ...over,
});

const catalog = (universities: UniversityFacts[]): Catalog => ({
  universities,
  faculties: [
    {
      id: IT,
      slug: 'computer-science-it',
      name: { en: 'IT', ru: 'ИТ', uz: 'AT' },
      programs: 1,
    },
    {
      id: BUSINESS,
      slug: 'business-management',
      name: { en: 'Business', ru: 'Бизнес', uz: 'Biznes' },
      programs: 1,
    },
  ],
  countries: [],
  programs: universities.length,
  builtAt: NOW,
});

describe('scales', () => {
  it('puts the grades of three countries on one scale', () => {
    expect(gradePercent({ value: 4, scale: 5 })).toBe(80);
    expect(gradePercent({ value: 3, scale: 4 })).toBe(80);
    expect(gradePercent({ value: 80, scale: 100 })).toBe(80);
    expect(gradePercent({ value: 4, scale: 4 })).toBe(100);
  });

  it.each([
    ['TOEFL_IBT', 72, 6],
    ['TOEFL_IBT', 71, 5.5],
    ['TOEFL_IBT', 95, 7],
    ['PTE', 55, 6.5],
    ['DUOLINGO', 110, 6],
    ['CAMBRIDGE', 176, 6.5],
    ['IELTS', 6.5, 6.5],
  ] as const)('%s %s equals IELTS %s', (test, score, band) => {
    expect(ieltsBand(test, score)).toBe(band);
  });

  it('reads the TOEFL scale of 2026, 1 to 6', () => {
    expect(ieltsBand('TOEFL_IBT', 4)).toBe(6);
    expect(ieltsBand('TOEFL_IBT', 4.5)).toBe(6.5);
    expect(ieltsBand('TOEFL_IBT', 6)).toBe(8);
    expect(isPossibleScore('TOEFL_IBT', 4.5)).toBe(true);
    // Nothing lies between the two scales.
    expect(isPossibleScore('TOEFL_IBT', 6.5)).toBe(false);
    expect(isPossibleScore('TOEFL_IBT', 121)).toBe(false);
  });

  it('refuses scores a test does not give', () => {
    expect(isPossibleScore('IELTS', 6.3)).toBe(false);
    expect(isPossibleScore('IELTS', 12)).toBe(false);
    expect(isPossibleScore('DUOLINGO', 5)).toBe(false);
  });

  it('measures how far two results are apart', () => {
    expect(exactBand('TOEFL_IBT', 79)).toBeCloseTo(6.25, 2);
    expect(exactBand('TOEFL_IBT', 0)).toBe(3);
    expect(exactBand('DUOLINGO', 160)).toBe(8.5);
  });

  it.each([
    ['60%', 60],
    ['60+', 60],
    ['3 out 4', 80],
    ['3 out of 4', 80],
    ['2.7 out of 4 / Psychology Programs – 3.0', 74],
    ['2.3 to 2.7 above out of 4', 66],
    ['4.5', 90],
    ['70', 70],
    ['3,5 out of 5', 70],
  ])('reads a minimum grade of "%s"', (text, percent) => {
    expect(gradePercent(parseGrade(text)!)).toBeCloseTo(percent, 5);
  });

  it.each(['1', '', null, 'good', '450', '0'])(
    'finds no grade in "%s"',
    (text) => {
      expect(parseGrade(text)).toBeNull();
    },
  );
});

describe('terms', () => {
  it('sorts months into two waves', () => {
    expect(termOf(2027, 9)).toEqual({ year: 2027, season: 'FALL' });
    expect(termOf(2027, 2)).toEqual({ year: 2027, season: 'SPRING' });
    expect(termOf(2027, 12)).toEqual({ year: 2028, season: 'SPRING' });
  });

  it('offers only terms one can still make', () => {
    expect(upcomingTerms(NOW, 3)).toEqual([
      { year: 2027, season: 'SPRING' },
      { year: 2027, season: 'FALL' },
      { year: 2028, season: 'SPRING' },
    ]);
    expect(upcomingTerms(new Date('2027-04-02T00:00:00Z'), 1)).toEqual([
      { year: 2027, season: 'FALL' },
    ]);
    expect(
      isReachable({ year: 2026, season: 'FALL' }, new Date('2026-12-16')),
    ).toBe(false);
  });

  it('takes a deadline long before the start for an old date', () => {
    const intake = (year: number, startMonth: number, deadline: string) =>
      intakeState({ year, startMonth, deadline: new Date(deadline) }, NOW);
    expect(intake(2027, 9, '2027-06-01')).toBe('open');
    expect(intake(2027, 9, '2026-07-14')).toBe('unclear');
    expect(intake(2027, 2, '2026-12-01')).toBeNull();
    expect(intake(2026, 9, '2026-07-14')).toBeNull();
  });
});

describe('answers', () => {
  it('keeps what makes sense and drops unknown keys', () => {
    expect(
      readAnswers({
        education: 'SCHOOL',
        fields: ['a', 'a', 'b'],
        countries: 'any',
        budget: 6000,
        english: { test: 'IELTS', score: 6.5, takenOn: '2026-05' },
        hacked: true,
      }),
    ).toEqual({
      education: 'SCHOOL',
      fields: ['a', 'b'],
      countries: 'any',
      budget: 6000,
      english: { test: 'IELTS', score: 6.5, takenOn: '2026-05' },
    });
  });

  it.each([
    { education: 'KINDERGARTEN' },
    { grade: { value: 6, scale: 5 } },
    { english: { test: 'IELTS', score: 10 } },
    { english: { test: 'IELTS', score: 6, takenOn: 'May' } },
    { countries: ['Poland'] },
    { fields: [] },
    { budget: -1 },
    { exams: { SAT: 9999 } },
    { start: { year: 2027, season: 'SUMMER' } },
  ])('refuses %j', (answers) => {
    expect(() => readAnswers(answers)).toThrow();
  });

  it('refuses something that is no object', () => {
    expect(() => readAnswers('x')).toThrow();
    expect(() => readAnswers(null)).toThrow();
  });

  it('leaves out stored answers that no longer fit', () => {
    expect(storedAnswers({ education: 'OLD_VALUE', budget: 6000 })).toEqual({
      budget: 6000,
    });
    expect(storedAnswers(null)).toEqual({});
  });

  it('knows whether there is something to look for', () => {
    expect(hasWishes({})).toBe(false);
    expect(hasWishes({ countries: 'any', budget: 'any' })).toBe(false);
    expect(hasWishes({ countries: [616] })).toBe(true);
  });
});

describe('requirements', () => {
  it('prefers the program, then the university, then what is usual', () => {
    const own = buildRequirement(
      'BACHELOR',
      {
        minEducationLevel: 'HIGH_SCHOOL',
        minGpa: 3,
        gpaScale: 4,
        minAge: null,
        maxAge: null,
        requiresInterview: false,
        requiresPortfolio: false,
        englishRequirementWaivable: true,
        languageTests: [
          { test: 'IELTS', minTotal: 5.5 },
          { test: 'DUOLINGO', minTotal: 2 },
        ],
        standardizedTests: [],
        documents: [],
      },
      {
        minEducationLevel: 'High School Diploma (12 years of education)',
        minGpa: '50%',
        languageRequirements: { ielts: { total: 7 } },
      },
    );
    expect(own.grade).toMatchObject({ percent: 80, source: 'program' });
    // "Duolingo 2" is a typing mistake, not a requirement.
    expect(own.english).toEqual({
      tests: [{ test: 'IELTS', min: 5.5 }],
      waivable: true,
      source: 'program',
    });
    expect(own.education).toEqual({
      diploma: 'SCHOOL',
      twelveYears: true,
      source: 'program',
    });

    const none = buildRequirement('MASTER', null, {
      minEducationLevel: '',
      minGpa: '1',
      languageRequirements: { ielts: { total: -1 } },
    });
    expect(none.education).toMatchObject({
      diploma: 'BACHELOR',
      source: 'typical',
    });
    expect(none.grade).toMatchObject({ percent: 60, source: 'typical' });
    expect(none.english).toMatchObject({ source: 'typical' });
  });

  it.each([
    ["Bachelor's Degree", 'BACHELOR', false],
    ['Undergraduate degree', 'BACHELOR', false],
    ["Master's degree", 'MASTER', false],
    ['High School Diploma (min 11 years of education)', 'SCHOOL', false],
    ['High School Diploma (12 years of education)', 'SCHOOL', true],
    ['12 years of education', 'SCHOOL', true],
    ['A-Level Diploma or MUFY', 'SCHOOL', true],
    ['General Secondary Education (High school Diploma)', 'SCHOOL', false],
  ])('reads "%s"', (text, diploma, twelveYears) => {
    expect(parseDiploma(text)).toEqual({ diploma, twelveYears });
  });

  it('needs one exam of a group', () => {
    const requirement = buildRequirement(
      'MASTER',
      {
        minEducationLevel: null,
        minGpa: null,
        gpaScale: null,
        minAge: null,
        maxAge: null,
        requiresInterview: false,
        requiresPortfolio: false,
        englishRequirementWaivable: false,
        languageTests: [],
        standardizedTests: [
          { test: 'GMAT', minScore: 595, status: 'REQUIRED' },
          { test: 'GRE', minScore: 320, status: 'REQUIRED' },
          { test: 'SAT', minScore: 1200, status: 'OPTIONAL' },
        ],
        documents: [],
      },
      null,
    );
    expect(requirement.exams).toEqual([
      [
        { test: 'GMAT', min: 595 },
        { test: 'GRE', min: 320 },
      ],
    ]);
  });
});

describe('suitability', () => {
  const at = (
    answers: Parameters<typeof suitability>[0],
    over: Partial<ProgramFacts> = {},
    place: Partial<UniversityFacts> = {},
    fields = ['computer-science-it'],
  ) => suitability(answers, program(over), university('u', place), fields);

  it('is full when every wish comes true', () => {
    expect(
      at({
        fields: [IT],
        countries: [616],
        budget: 6000,
        start: { year: 2027, season: 'FALL' },
      }).percent,
    ).toBe(100);
  });

  it('counts only the wishes that were named', () => {
    expect(at({}, {}, {}, []).percent).toBeNull();
    expect(
      at({ countries: 'any', budget: 'any', start: 'any' }, {}, {}, []).percent,
    ).toBeNull();
    expect(at({ budget: 6000 }, {}, {}, []).wishes).toHaveLength(1);
  });

  it('stays low in the wrong country, however well the rest fits', () => {
    const { percent } = at({ fields: [IT], countries: [276], budget: 6000 });
    expect(percent).toBe(45);
  });

  it('stays low without the field, higher for a neighbouring one', () => {
    const law = at({ fields: [IT] }, { field: 'law-political-science' });
    const maths = at({ fields: [IT] }, { field: 'mathematics-statistics' });
    expect(law.percent).toBe(0);
    expect(maths.percent).toBe(60);
    expect(at({ fields: [IT] }, { field: null }).percent).toBe(0);
  });

  it('lets a price go a little over the budget', () => {
    const price = (priceUsd: number | null) =>
      at({ budget: 4000 }, { priceUsd }, {}, []).percent;
    expect(price(4000)).toBe(100);
    expect(price(4400)).toBe(75);
    expect(price(5000)).toBe(60);
    expect(price(8000)).toBe(0);
    expect(price(null)).toBe(50);
  });

  it('compares the price with a scholarship when one is wanted', () => {
    const over = { priceUsd: 8000, reducedUsd: 4000 };
    expect(
      at({ budget: 4000, scholarship: 'nice' }, over, {}, []).wishes[0].score,
    ).toBe(1);
    expect(
      at({ budget: 4000, scholarship: 'no' }, over, {}, []).wishes[0].score,
    ).toBe(0);
  });

  it('takes "only with a scholarship" seriously', () => {
    const must = { countries: [616], scholarship: 'must' as const };
    expect(at(must, {}, {}, []).percent).toBe(45);
    expect(at(must, {}, { hasScholarship: true }, []).percent).toBeGreaterThan(
      80,
    );
    expect(at(must, {}, { hasFullScholarship: true }, []).percent).toBe(100);
  });

  it('looks at the start', () => {
    const start = { start: { year: 2027, season: 'SPRING' as const } };
    expect(at(start, {}, {}, []).wishes[0].note).toBe('anotherTerm');
    expect(at(start, { rolling: true }, {}, []).percent).toBe(100);
    expect(at(start, { starts: [] }, {}, []).wishes[0].note).toBe('unknown');
  });
});

describe('eligibility', () => {
  const of = (
    answers: Parameters<typeof eligibility>[0],
    over: Partial<ProgramFacts> = {},
    place: Partial<UniversityFacts> = {},
  ) => eligibility(answers, program(over), university('u', place), NOW);
  const check = (result: ReturnType<typeof of>, key: string) =>
    result.checks.find((c) => c.key === key)!;

  const strong = {
    education: 'SCHOOL' as const,
    grade: { value: 4.5, scale: 5 as const },
    english: { test: 'IELTS' as const, score: 6.5 },
  };

  it('is full for somebody who has everything', () => {
    const result = of(strong);
    expect(result).toMatchObject({
      percent: 100,
      estimate: false,
      standing: 'ready',
    });
  });

  it('gives no figure without a grade and a language level', () => {
    expect(of({ education: 'SCHOOL' })).toMatchObject({
      percent: null,
      standing: 'unknown',
    });
  });

  it('never says "you qualify" on half the facts', () => {
    const result = of({ ...strong, english: undefined });
    expect(result.percent).toBe(100);
    expect(result.estimate).toBe(true);
    expect(result.standing).toBe('unknown');
  });

  it('marks a requirement that is only usual as an estimate', () => {
    const result = of(strong, {
      requirement: buildRequirement('BACHELOR', null, null),
    });
    expect(result.percent).toBe(100);
    expect(result.estimate).toBe(true);
  });

  it('sees that a small gap is small', () => {
    const half = of({ ...strong, english: { test: 'IELTS', score: 5.5 } });
    expect(check(half, 'english').status).toBe('close');
    expect(half.standing).toBe('close');
    expect(half.percent).toBeGreaterThan(70);
    const far = of({ ...strong, english: { test: 'IELTS', score: 4 } });
    expect(check(far, 'english').status).toBe('missing');
    expect(far.percent).toBeLessThan(half.percent!);
  });

  it('compares with the same test first, with another by its worth', () => {
    expect(
      check(
        of({ ...strong, english: { test: 'TOEFL_IBT', score: 72 } }),
        'english',
      ).status,
    ).toBe('met');
    const duolingo = check(
      of({ ...strong, english: { test: 'DUOLINGO', score: 110 } }),
      'english',
    );
    expect(duolingo).toMatchObject({ status: 'met', note: 'otherTest' });
  });

  it('does not count a certificate that has run out', () => {
    const result = of({
      ...strong,
      english: { test: 'IELTS', score: 7, takenOn: '2024-05' },
    });
    expect(check(result, 'english')).toMatchObject({
      status: 'close',
      note: 'expired',
    });
    expect(
      check(
        of({ ...strong, english: { test: 'IELTS', score: 7, expired: true } }),
        'english',
      ).note,
    ).toBe('expired');
    expect(
      check(
        of({
          ...strong,
          english: { test: 'IELTS', score: 7, takenOn: '2025-01' },
        }),
        'english',
      ).status,
    ).toBe('met');
  });

  it('treats a level without a certificate as work to do', () => {
    const enough = of({ ...strong, english: { level: 'B2' } });
    expect(check(enough, 'english')).toMatchObject({
      status: 'close',
      note: 'takeTest',
    });
    const low = of({ ...strong, english: { level: 'A2', national: true } });
    expect(check(low, 'english').status).toBe('missing');
  });

  it('needs no certificate where the university needs none', () => {
    const result = of(
      { ...strong, english: undefined },
      {},
      { noCertificate: true },
    );
    expect(check(result, 'english')).toMatchObject({
      status: 'met',
      note: 'notNeeded',
    });
    expect(result.standing).toBe('ready');
  });

  it('knows that eleven years of school are one short of twelve', () => {
    const twelve = {
      requirement: buildRequirement('BACHELOR', null, {
        minEducationLevel: '12 years of education',
        minGpa: '60%',
        languageRequirements: { ielts: { total: 6 } },
      }),
    };
    expect(check(of(strong, twelve), 'education')).toMatchObject({
      status: 'close',
      note: 'twelveYears',
    });
    for (const education of ['COLLEGE', 'BACHELOR_STUDENT'] as const) {
      expect(
        check(of({ ...strong, education }, twelve), 'education').status,
      ).toBe('met');
    }
  });

  it('lets people apply before they graduate, but not a step too early', () => {
    expect(
      check(of({ ...strong, education: 'SCHOOL_STUDENT' }), 'education'),
    ).toMatchObject({ status: 'met', note: 'afterGraduation' });
    const master = {
      level: 'MASTER' as const,
      requirement: buildRequirement('MASTER', null, null),
    };
    expect(
      check(
        of({ ...strong, education: 'BACHELOR_STUDENT' }, master),
        'education',
      ).status,
    ).toBe('met');
    const tooEarly = of(strong, master);
    expect(tooEarly.percent).toBeLessThanOrEqual(15);
    expect(tooEarly.standing).toBe('prepare');
  });

  it('does not ask for English where the studies are in another language', () => {
    const result = of(strong, { otherLanguage: 'Turkish' });
    expect(check(result, 'english')).toMatchObject({
      status: 'close',
      note: 'otherLanguage',
      need: { language: 'Turkish' },
    });
  });

  it('takes everybody on a language course', () => {
    const result = of(
      { education: 'SCHOOL' },
      {
        level: 'LANGUAGE_COURSE',
        requirement: buildRequirement('LANGUAGE_COURSE', null, null),
      },
    );
    expect(result).toMatchObject({ percent: 100, standing: 'ready' });
  });

  it('keeps an exam nobody asked about open', () => {
    const sat = {
      requirement: {
        ...program().requirement,
        exams: [[{ test: 'SAT' as const, min: 1200 }]],
      },
    };
    expect(of(strong, sat).standing).toBe('close');
    expect(of({ ...strong, exams: { SAT: 1300 } }, sat).standing).toBe('ready');
    expect(
      check(of({ ...strong, exams: { SAT: 1000 } }, sat), 'exam').status,
    ).toBe('missing');
  });

  it('lets missing papers decide nothing', () => {
    const result = of({ ...strong, documents: [] });
    expect(check(result, 'documents').status).toBe('missing');
    expect(result.standing).toBe('ready');
    expect(result.percent).toBe(95);
  });

  it('checks the age when the account knows it', () => {
    const young = {
      requirement: { ...program().requirement, minAge: 18 },
    };
    const born = (date: string) =>
      eligibility(strong, program(young), university('u'), NOW, {
        birthDate: new Date(date),
      });
    expect(check(born('2009-12-17'), 'age').status).toBe('missing');
    expect(check(born('2008-12-16'), 'age').status).toBe('met');
  });
});

describe('matching', () => {
  const answers = {
    education: 'SCHOOL' as const,
    level: 'BACHELOR' as const,
    fields: [IT],
    countries: [616],
    budget: 6000,
    grade: { value: 4.5, scale: 5 as const },
    english: { test: 'IELTS' as const, score: 6 },
  };

  it('takes both figures from one program', () => {
    const match = matchUniversity(
      answers,
      university('u', {
        programs: [
          program({ id: 'dear', priceUsd: 30000 }),
          program({ id: 'fits' }),
          program({
            id: 'law',
            field: 'law-political-science',
            priceUsd: 1000,
          }),
        ],
      }),
      ['computer-science-it'],
      NOW,
    )!;
    expect(match.best.program.id).toBe('fits');
    expect(match.programs.map((p) => p.program.id)).toEqual([
      'fits',
      'dear',
      'law',
    ]);
    expect(match.fitting).toBe(1);
  });

  it('leaves out universities without the level', () => {
    expect(
      matchUniversity({ ...answers, level: 'PHD' }, university('u'), [], NOW),
    ).toBeNull();
  });

  it('puts what suits and what is in reach first', () => {
    const hard = buildRequirement('BACHELOR', null, {
      minEducationLevel: 'High School',
      minGpa: '95%',
      languageRequirements: { ielts: { total: 8 } },
    });
    const order = matchAll(
      answers,
      catalog([
        university('abroad', { countryCode: 276 }),
        university('hard', {
          programs: [program({ universityId: 'hard', requirement: hard })],
        }),
        university('good'),
      ]),
      NOW,
    ).map((m) => m.university.id);
    expect(order).toEqual(['good', 'hard', 'abroad']);
  });

  it('prefers the recommended one among equals', () => {
    const order = matchAll(
      answers,
      catalog([
        university('a'),
        university('b', { isRecommended: true }),
        university('c'),
      ]),
      NOW,
    ).map((m) => m.university.id);
    expect(order[0]).toBe('b');
  });

  it('mixes countries that are as good as each other', () => {
    const order = matchAll(
      { ...answers, countries: [616, 428] },
      catalog([
        ...['a', 'b', 'c', 'd', 'e'].map((id) =>
          university(id, { isRecommended: true }),
        ),
        university('latvia', { countryCode: 428 }),
      ]),
      NOW,
    ).map((m) => m.university.id);
    expect(order.indexOf('latvia')).toBe(3);
  });

  it('lets a second university in before the fourth program of the first', () => {
    const many = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'].map((id) =>
      program({ id, universityId: 'a' }),
    );
    const order = orderPrograms(
      matchAll(
        answers,
        catalog([
          university('a', { programs: many }),
          university('b', {
            programs: [program({ id: 'b1', universityId: 'b', years: 4 })],
          }),
        ]),
        NOW,
      ),
    );
    expect(order.slice(0, 3)).toContain('b1');
    expect(order).toHaveLength(7);
  });

  it('answers something even when nothing was answered', () => {
    const matches = matchAll({}, catalog([university('a')]), NOW);
    expect(matches).toHaveLength(1);
    expect(matches[0].best.suitability.percent).toBeNull();
    expect(summarize({}, matches)).toMatchObject({ fits: null, gaps: [] });
  });

  it('survives a faculty that was removed', () => {
    const [match] = matchAll(
      { fields: ['gone'] },
      catalog([university('a')]),
      NOW,
    );
    expect(match.best.suitability.percent).toBeNull();
  });

  it('sums up for the CRM', () => {
    const matches = matchAll(
      { ...answers, english: { level: 'B1' } },
      catalog([university('a'), university('b', { countryCode: 276 })]),
      NOW,
    );
    expect(
      summarize({ ...answers, english: { level: 'B1' } }, matches),
    ).toMatchObject({
      level: 'BACHELOR',
      fits: 1,
      ready: 0,
      gaps: ['english'],
      best: [{ universityId: 'a', suitability: 100 }],
    });
  });

  it('says what one step more would bring', () => {
    const needs = (band: number) =>
      buildRequirement('BACHELOR', null, {
        minEducationLevel: 'High School',
        minGpa: '60%',
        languageRequirements: { ielts: { total: band } },
      });
    const places = [
      ...['a', 'b', 'c'].map((id) =>
        university(id, {
          programs: [program({ universityId: id, requirement: needs(6.5) })],
        }),
      ),
      university('dear', {
        programs: [program({ universityId: 'dear', priceUsd: 9500 })],
      }),
      university('latvia', { countryCode: 428 }),
    ];
    const all = catalog(places);
    const matches = matchAll(answers, all, NOW);
    expect(matches.filter((m) => fits(m) && isReady(m))).toHaveLength(0);
    const insights = findInsights(answers, matches, all, NOW);
    expect(insights).toEqual([
      { kind: 'english', band: 6.5, gain: 3 },
      { kind: 'budget', budget: 10000, gain: 1 },
      { kind: 'country', countryCode: 428, gain: 1 },
    ]);
  });
});

describe('catalog', () => {
  const fee = (tuitionFeeType: string, duration: number | null) => ({
    tuitionFeeType,
    tuitionFeeCurrency: 'EUR',
    duration,
  });

  it('turns every price into the price of a year', () => {
    expect(yearlyPrice(3000, fee('tuition_per_semester', 3))?.amount).toBe(
      6000,
    );
    expect(yearlyPrice(12000, fee('programm_fee', 4))?.amount).toBe(3000);
    expect(yearlyPrice(12000, fee('programm_fee', 1))?.amount).toBe(12000);
    expect(yearlyPrice(12000, fee('first_year_tuition', 3))?.amount).toBe(
      12000,
    );
    expect(yearlyPrice(0, fee('tuition_per_year', 3))).toBeNull();
    expect(yearlyPrice(12, fee('tuition_per_year', 3))).toBeNull();
    expect(yearlyPrice(null, fee('tuition_per_year', 3))).toBeNull();
  });

  it('leaves out a program whose title names another degree', () => {
    expect(contradicts('MSc Management', 'BACHELOR')).toBe(true);
    expect(contradicts('PhD - Management', 'BACHELOR')).toBe(true);
    expect(
      contradicts(
        'Bachelor of Medical Science and Doctor of Medicine',
        'BACHELOR',
      ),
    ).toBe(false);
    expect(contradicts('BSc (Hons) Computing', 'FOUNDATION')).toBe(false);
    expect(contradicts('Economics', 'MASTER')).toBe(false);
  });

  it('places a program without a faculty by its title', () => {
    expect(fieldFromTitle('Hotel Management')).toBe('hospitality-tourism');
    expect(fieldFromTitle('Data Science and Analytics')).toBe(
      'computer-science-it',
    );
    expect(fieldFromTitle('International Business')).toBe(
      'business-management',
    );
    expect(fieldFromTitle('Xyz')).toBeNull();
    expect(closeness('computer-science-it', 'mathematics-statistics')).toBe(
      closeness('mathematics-statistics', 'computer-science-it'),
    );
  });
});
