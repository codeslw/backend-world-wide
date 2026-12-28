import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../db/prisma.service';
import { LEVELS, storedAnswers } from '../matching/answers';
import { MatchingCatalog } from '../matching/catalog.service';
import type {
  Catalog,
  Price,
  ProgramFacts,
  UniversityFacts,
} from '../matching/facts';
import { MatchingService } from '../matching/matching.service';
import { Language, MatchItem, programFacts } from '../matching/view';
import { COMPANY, HOW_IT_WORKS } from './company';
import { known, localized, named, plain, simple } from './text';
import { ToolInput, ToolName, TOOLS } from './tools';
import type {
  Found,
  ProgramCard,
  ScholarshipCard,
  UniversityCard,
} from './types';

/** What people call countries whose name in the catalog is another one. */
const ALSO_CALLED: Record<string, string> = {
  usa: 'united states',
  us: 'united states',
  america: 'united states',
  'united states of america': 'united states',
  uk: 'united kingdom',
  england: 'united kingdom',
  britain: 'united kingdom',
  'great britain': 'united kingdom',
  uae: 'united arab emirates',
  emirates: 'united arab emirates',
  korea: 'south korea',
  'republic of korea': 'south korea',
  czechia: 'czech republic',
  turkiye: 'turkey',
  holland: 'netherlands',
  'the netherlands': 'netherlands',
};

/** Ranks are typed in as 99999 for "none". */
const realRank = (rank: number | null) =>
  rank && rank > 0 && rank < 9999 ? rank : null;

const byPrice = (a: number | null, b: number | null) =>
  (a ?? Infinity) - (b ?? Infinity) || 0;

interface Who {
  language: Language;
  userId?: string;
}

/** Answers the tools of the assistant from the catalog and the database. */
@Injectable()
export class AssistantKnowledge {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: MatchingCatalog,
    private readonly matching: MatchingService,
  ) {}

  /** The names the model may use for countries and fields, for its instructions. */
  async vocabulary() {
    const { countries, faculties } = await this.catalog.get();
    return {
      countries: countries.map((c) => c.name.en).sort(),
      fields: faculties.map((f) => f.slug).sort(),
    };
  }

  /** Answers of the quick form with names in place of ids. */
  async describeAnswers(raw: unknown): Promise<object | null> {
    const answers = storedAnswers(raw);
    if (!Object.keys(answers).length) return null;
    const { faculties, countries } = await this.catalog.get();
    const { fields, countries: codes, budget, ...rest } = answers;
    return known({
      ...rest,
      fields: Array.isArray(fields)
        ? faculties.filter((f) => fields.includes(f.id)).map((f) => f.slug)
        : fields,
      countries: Array.isArray(codes)
        ? countries.filter((c) => codes.includes(c.code)).map((c) => c.name.en)
        : codes,
      budget_usd_a_year: budget,
    });
  }

  /** Checks what the model sent and runs the tool. */
  async use(name: string, input: unknown, who: Who): Promise<Found> {
    if (!Object.prototype.hasOwnProperty.call(TOOLS, name)) {
      throw new ToolError(`There is no tool "${name}".`);
    }
    const tool = name as ToolName;
    const parsed = TOOLS[tool].schema.safeParse(input);
    if (!parsed.success) {
      const problems = parsed.error.issues.map(
        ({ path, message }) => `${path.join('.') || 'input'}: ${message}`,
      );
      throw new ToolError(`Wrong input. ${problems.join('; ')}`);
    }
    return (this[tool] as (input: unknown, who: Who) => Promise<Found>)(
      parsed.data,
      who,
    );
  }

  private async recommend_universities(
    input: ToolInput<'recommend_universities'>,
    { language, userId }: Who,
  ): Promise<Found> {
    const catalog = await this.catalog.get();
    const { limit, fields, countries, budget, ...rest } = input;
    const notes: string[] = [];
    const wanted: Record<string, unknown> = { ...rest };

    if (fields) {
      const ids = fields.flatMap(
        (slug) => catalog.faculties.find((f) => f.slug === slug)?.id ?? [],
      );
      if (ids.length < fields.length) {
        notes.push('Some fields are not in the list and were left out.');
      }
      if (ids.length) wanted.fields = ids;
    }
    if (countries) {
      const codes: number[] = [];
      for (const name of countries) {
        const country = findCountry(catalog, name);
        if (country) codes.push(country.code);
        else notes.push(`We have no universities in ${name}.`);
      }
      if (codes.length) wanted.countries = codes;
    }
    if (budget) {
      const usd = await this.usd(budget);
      if (usd === null) notes.push(`Unknown currency ${budget.currency}.`);
      else {
        // The engine takes nothing below 500; the order stays the same.
        wanted.budget = Math.min(200_000, Math.max(500, Math.round(usd)));
        notes.push(`The budget is about ${Math.round(usd)} USD a year.`);
      }
    }
    const answers = storedAnswers(wanted);
    for (const key of Object.keys(wanted)) {
      if (wanted[key] !== undefined && !(key in answers)) {
        notes.push(`"${key}" makes no sense and was left out.`);
      }
    }

    const list = await this.matching.list(answers, language, userId);
    const items = list.items.slice(0, limit);
    const best = (item: MatchItem) => {
      const university = catalog.universities.find(
        (u) => u.id === item.university.id,
      )!;
      return {
        university,
        program: university.programs.find((p) => p.id === item.program.id)!,
      };
    };
    return {
      result: known({
        notes,
        level: list.level,
        universities_with_this_level: list.total,
        universities_that_suit: list.fits,
        of_those_requirements_met: list.ready,
        results: items.map((item) => describeMatch(item, best(item).program)),
        what_would_give_more_choice: list.insights.map((insight) =>
          'countryCode' in insight
            ? {
                kind: insight.kind,
                country: catalog.countries.find(
                  (c) => c.code === insight.countryCode,
                )?.name.en,
                more_universities: insight.gain,
              }
            : insight,
        ),
      }),
      // The model may point to the university or to its program.
      cards: items.flatMap((item) => {
        const { university, program } = best(item);
        return [
          {
            ...universityCard(university, language),
            match: {
              suitability: item.suitability,
              eligibility: item.eligibility,
              program: item.program,
            },
          },
          programCard(university, program, language),
        ];
      }),
    };
  }

  private async search_universities(
    input: ToolInput<'search_universities'>,
    { language }: Who,
  ): Promise<Found> {
    const catalog = await this.catalog.get();
    const { name, city, level, field, limit } = input;
    const country = input.country && findCountry(catalog, input.country);
    if (input.country && !country) return nothingIn(input.country, catalog);

    const suits = (program: ProgramFacts) =>
      (!level || program.level === level) &&
      (!field || program.field === field);
    const found = catalog.universities
      .filter(
        (u) =>
          (!country || u.countryCode === country.code) &&
          (!name || named(u.name, name)) &&
          (!city || named(u.city.en, city)) &&
          (!input.with_scholarship || u.hasScholarship) &&
          (!input.without_language_certificate || u.noCertificate),
      )
      .map((university) => ({
        university,
        programs: university.programs.filter(suits),
      }))
      .filter(({ programs }) => programs.length)
      .map((entry) => ({ ...entry, cheapest: cheapest(entry.programs) }));
    found.sort((a, b) =>
      input.sort === 'cheapest'
        ? byPrice(a.cheapest?.priceUsd ?? null, b.cheapest?.priceUsd ?? null)
        : Number(b.university.isRecommended) -
            Number(a.university.isRecommended) ||
          b.programs.length - a.programs.length,
    );
    const shown = found.slice(0, limit);
    return {
      result: {
        total: found.length,
        results: shown.map(({ university: u, programs, cheapest: low }) =>
          known({
            id: u.id,
            name: u.name,
            city: u.city.en,
            country: u.country.en,
            type: u.type,
            programs: programs.length,
            tuition_from: low && describePrice(low.price, low.priceUsd),
            scholarship: u.hasFullScholarship
              ? 'full available'
              : u.hasScholarship
                ? 'available'
                : 'none listed',
            takes_students_without_language_certificate: u.noCertificate,
          }),
        ),
      },
      cards: shown.map(({ university, programs }) =>
        universityCard(university, language, programs),
      ),
    };
  }

  private async get_university(
    { university_id: id }: ToolInput<'get_university'>,
    { language }: Who,
  ): Promise<Found> {
    const [row, catalog] = await Promise.all([
      this.prisma.university.findUnique({
        where: { id },
        include: {
          country: true,
          city: true,
          scholarships: {
            where: { isVisible: true },
            select: {
              id: true,
              title: true,
              amount: true,
              isFullScholarship: true,
            },
          },
          admissionRequirements: true,
          rankings: { include: { organization: true } },
          accreditations: { include: { accreditation: true } },
          campuses: {
            where: { status: 'ACTIVE' },
            select: { name: true, address: true },
          },
          agencyService: true,
        },
      }),
      this.catalog.get(),
    ]);
    if (!row) throw new ToolError('There is no university with this id.');
    const facts = catalog.universities.find((u) => u.id === id);
    return {
      result: known({
        id,
        name: row.name,
        city: row.city.nameEn,
        country: row.country.nameEn,
        address: row.address,
        type: row.type,
        founded: row.established,
        students: row.studentsCount,
        website: row.website,
        world_rank: realRank(row.ranking),
        acceptance_rate_percent: row.acceptanceRate,
        application_fee: row.avgApplicationFee && {
          amount: row.avgApplicationFee,
          currency: row.applicationFeeCurrency ?? 'USD',
          refundable: row.isAdmissionFeeRefundable,
        },
        takes_students_without_language_certificate:
          row.canApplyWithoutLanguageCert,
        extra_costs: row.additionalExpenses,
        about: plain(localized(row, 'description', language) as string, 1200),
        programs: facts
          ? LEVELS.flatMap((level) => describeLevel(facts, level) ?? [])
          : 'No programs listed yet.',
        scholarships: row.scholarships,
        general_requirements: row.admissionRequirements.map((r) =>
          known({
            level: r.programLevel,
            education: r.minEducationLevel,
            minimum_grade: r.minGpa,
            language_tests: r.languageRequirements,
            text: plain(r.entryRequirements, 700),
          }),
        ),
        rankings: row.rankings.map((r) =>
          known({
            by: r.organization.title,
            rank: realRank(r.rank),
            category: r.category,
            year: r.year,
          }),
        ),
        accreditations: row.accreditations.map((a) => a.accreditation.title),
        campuses: row.campuses,
        our_help_with_admission: row.agencyService && {
          name: localized(row.agencyService, 'name', language),
          packages: packages(row.agencyService.tariffs, language),
        },
      }),
      cards: facts && [
        universityCard(facts, language),
        ...LEVELS.flatMap((level) => listed(facts, level)).map((program) =>
          programCard(facts, program, language),
        ),
        ...row.scholarships.map((s) => scholarshipCard(s, row)),
      ],
    };
  }

  private async search_programs(
    input: ToolInput<'search_programs'>,
    { language }: Who,
  ): Promise<Found> {
    const catalog = await this.catalog.get();
    const { title, level, field, limit } = input;
    const country = input.country && findCountry(catalog, input.country);
    if (input.country && !country) return nothingIn(input.country, catalog);
    const most = input.max_tuition ? await this.usd(input.max_tuition) : null;
    if (input.max_tuition && most === null) {
      throw new ToolError(`Unknown currency ${input.max_tuition.currency}.`);
    }

    const found = catalog.universities
      .filter(
        (u) =>
          (!country || u.countryCode === country.code) &&
          (!input.university_id || u.id === input.university_id),
      )
      .flatMap((university) =>
        university.programs
          .filter(
            (p) =>
              (!level || p.level === level) &&
              (!field || p.field === field) &&
              (!title || named(p.title, title)) &&
              (most === null || (p.priceUsd !== null && p.priceUsd <= most)),
          )
          .map((program) => ({ university, program })),
      );
    found.sort((a, b) =>
      input.sort === 'cheapest'
        ? byPrice(a.program.priceUsd, b.program.priceUsd)
        : Number(b.program.starts.some((s) => s.state === 'open')) -
            Number(a.program.starts.some((s) => s.state === 'open')) ||
          Number(b.university.isRecommended) -
            Number(a.university.isRecommended) ||
          byPrice(a.program.priceUsd, b.program.priceUsd),
    );
    // Eight programs of one university are not much of a choice.
    const shown = input.university_id
      ? found.slice(0, limit)
      : spread(found, ({ university }) => university.id, limit);
    return {
      result: {
        total: found.length,
        universities: new Set(found.map(({ university }) => university.id))
          .size,
        results: shown.map(({ university, program }) => ({
          ...describeProgram(program),
          university: university.name,
          university_id: university.id,
          country: university.country.en,
        })),
      },
      cards: shown.map(({ university, program }) =>
        programCard(university, program, language),
      ),
    };
  }

  private async get_program(
    { program_id: id }: ToolInput<'get_program'>,
    { language }: Who,
  ): Promise<Found> {
    const [row, catalog] = await Promise.all([
      this.prisma.universityProgram.findFirst({
        where: { OR: [{ id }, { slug: id }], isActive: true },
        include: {
          university: { select: { id: true, name: true } },
          studyLanguage: true,
          faculty: { select: { nameEn: true } },
          intakes: { include: { intake: true } },
          scholarships: {
            where: { isVisible: true },
            select: { id: true, title: true, amount: true },
          },
          admissionRequirement: {
            include: {
              languageTests: true,
              standardizedTests: true,
              documents: { orderBy: { sortOrder: 'asc' } },
            },
          },
        },
      }),
      this.catalog.get(),
    ]);
    if (!row) throw new ToolError('There is no program with this id.');
    const university = catalog.universities.find(
      (u) => u.id === row.universityId,
    );
    const facts = university?.programs.find((p) => p.id === row.id);
    const text = (field: string, limit: number) =>
      plain(localized(row, field, language) as string, limit);
    const needs = row.admissionRequirement;
    return {
      result: known({
        id: row.id,
        title: row.title,
        level: row.studyLevel,
        field: row.faculty?.nameEn,
        university: row.university.name,
        university_id: row.university.id,
        ...(facts && describeProgram(facts)),
        study_mode: row.studyMode,
        taught_in: row.studyLanguage?.nameEn,
        credits: row.credits,
        application_fee: row.applicationFee && {
          amount: row.applicationFee,
          currency: row.applicationFeeCurrency ?? 'USD',
          refundable: row.isApplicationFeeRefundable,
        },
        extra_costs: row.additionalExpenses,
        starts: row.intakes
          .map(({ intake }) => intake)
          .sort((a, b) => a.year - b.year || a.startMonth - b.startMonth)
          .map((intake) => ({
            start: `${intake.year}-${String(intake.startMonth).padStart(2, '0')}`,
            apply_by: intake.deadline.toISOString().slice(0, 10),
          })),
        applications_all_year: row.hasRollingIntakes,
        scholarships: row.scholarships,
        requirements: needs
          ? known({
              education: needs.minEducationLevel,
              education_note: needs.minEducationLevelNote,
              minimum_grade:
                needs.minGpa && `${needs.minGpa} of ${needs.gpaScale ?? 4}`,
              subjects: needs.requiredSubjects,
              work_experience_years: needs.minWorkExperienceYears,
              age_from: needs.minAge,
              age_to: needs.maxAge,
              interview: needs.requiresInterview,
              portfolio: needs.requiresPortfolio,
              english_can_be_waived: needs.englishRequirementWaivable,
              waiver: plain(
                localized(needs, 'englishWaiverNote', language) as string,
                300,
              ),
              notes: plain(
                localized(needs, 'additionalNotes', language) as string,
                500,
              ),
              language_tests: needs.languageTests.map((t) =>
                known({ test: t.test, minimum: t.minTotal }),
              ),
              exams: needs.standardizedTests.map((t) =>
                known({ test: t.test, minimum: t.minScore, status: t.status }),
              ),
              documents: needs.documents.map((d) =>
                known({
                  kind: d.kind,
                  status: d.status,
                  quantity: d.quantity,
                  label: localized(d, 'label', language),
                }),
              ),
            })
          : 'Not listed for this program; see general_requirements of the university.',
        about: text('description', 1000),
        curriculum: text('curriculum', 900),
        careers: text('careerOutcomes', 600),
      }),
      cards: facts && [programCard(university!, facts, language)],
    };
  }

  private async get_country(
    { country: name }: ToolInput<'get_country'>,
    { language }: Who,
  ): Promise<Found> {
    const catalog = await this.catalog.get();
    const rows = await this.prisma.country.findMany();
    const row = rows.find((c) =>
      sameCountry([c.nameEn, c.nameRu, c.nameUz], name),
    );
    if (!row) return nothingIn(name, catalog);
    const universities = catalog.universities.filter(
      (u) => u.countryCode === row.code,
    );
    const low = cheapest(universities.flatMap((u) => u.programs));
    const range = (
      from: number | null,
      to: number | null,
      currency: string | null,
    ) => (from || to) && known({ from, to, currency });
    return {
      result: known({
        name: row.nameEn,
        page: `/destinations/${row.code}`,
        our_universities: universities.length,
        with_scholarships: universities.filter((u) => u.hasScholarship).length,
        lowest_yearly_tuition_with_us:
          low && describePrice(low.price, low.priceUsd),
        about: plain(localized(row, 'overview', language) as string, 900),
        usual_tuition: range(
          row.tuitionMin,
          row.tuitionMax,
          row.tuitionCurrency,
        ),
        living_costs_a_month: range(
          row.costOfLivingMin,
          row.costOfLivingMax,
          row.costOfLivingCurrency,
        ),
        rent_a_month: range(
          row.averageRentMin,
          row.averageRentMax,
          row.rentCurrency,
        ),
        proof_of_funds: row.proofOfFundsAmount,
        scholarships: row.scholarshipAvailability,
        visa_needed: row.isVisaRequired,
        visa_processing_time: row.visaProcessingTime,
        visa_acceptance_rate: row.visaAcceptanceRate,
        visa_interview: row.visaInterviewRequired,
        visa_fee: row.visaFee && `${row.visaFee} ${row.visaFeeCurrency ?? ''}`,
        visa_documents: plain(row.visaRequiredDocuments, 800),
        family_visa: row.dependentVisaAvailable,
        insurance:
          row.insuranceFee &&
          `${row.insuranceFee} ${row.insuranceFeeCurrency ?? ''}`,
        other_expenses: row.otherExpenses,
        work_while_studying: row.workingDuringStudiesAllowed,
        work_hours: row.partTimeWorkHours,
        work_hours_bachelor: row.workingHoursBachelor,
        work_hours_master: row.workingHoursMaster,
        stay_to_work_afterwards: row.postStudyWorkDuration,
        way_to_residence: row.prPathwayAvailable,
        main_starts: row.majorIntakes,
        when_to_apply: row.applicationTimeline,
        language_tests: row.acceptedLanguageTests,
        exams: row.standardizedTestsRequired,
        gap_years: row.gapAcceptance,
        accommodation: row.accommodationTypes,
        safety: row.safetyIndex,
        healthcare: row.healthcareDetails,
        international_students: row.internationalStudentPopulation,
        halal_food: row.hasHalalFood,
      }),
    };
  }

  private async search_scholarships(
    input: ToolInput<'search_scholarships'>,
  ): Promise<Found> {
    const catalog = await this.catalog.get();
    const country = input.country && findCountry(catalog, input.country);
    if (input.country && !country) return nothingIn(input.country, catalog);
    const where: Prisma.ScholarshipWhereInput = {
      isVisible: true,
      id: input.scholarship_id,
      universityId: input.university_id,
      university: country ? { countryCode: country.code } : undefined,
      isFullScholarship: input.only_full || undefined,
    };
    const [total, rows] = await Promise.all([
      this.prisma.scholarship.count({ where }),
      this.prisma.scholarship.findMany({
        where,
        take: input.limit,
        orderBy: [{ isFullScholarship: 'desc' }, { title: 'asc' }],
        include: {
          university: {
            select: { id: true, name: true, logoUrl: true, country: true },
          },
        },
      }),
    ]);
    const length = input.scholarship_id ? 2000 : 220;
    return {
      result: {
        total,
        results: rows.map((s) =>
          known({
            id: s.id,
            title: s.title,
            amount: s.amount,
            covers_whole_tuition: s.isFullScholarship,
            given_automatically: s.isAutoApplied,
            university: s.university.name,
            university_id: s.university.id,
            country: s.university.country.nameEn,
            levels: s.programLevels,
            nationalities: s.nationalities,
            about: plain(s.overview, length),
            who_can_get_it: plain(s.eligibilityCriteria, length),
            ...(input.scholarship_id && {
              how_it_works: plain(s.howItWorks, 1200),
              value: plain(s.scholarshipValue, 1200),
              important: plain(s.importantNotes, 1200),
            }),
          }),
        ),
      },
      cards: rows.map((s) => scholarshipCard(s, s.university)),
    };
  }

  private async get_company_info(
    { topic }: ToolInput<'get_company_info'>,
    { language }: Who,
  ): Promise<Found> {
    if (topic === 'contacts') return { result: COMPANY };
    if (topic === 'process') {
      return {
        result: { steps: HOW_IT_WORKS, consultation: COMPANY.consultation },
      };
    }
    if (topic === 'about') {
      const [page, founders, milestones] = await Promise.all([
        this.prisma.aboutPage.findFirst(),
        this.prisma.founder.findMany({ orderBy: { sortOrder: 'asc' } }),
        this.prisma.milestone.findMany({ orderBy: { sortOrder: 'asc' } }),
      ]);
      return {
        result: known({
          page: '/about',
          operator: COMPANY.operator,
          about:
            page && plain(localized(page, 'introBody', language) as string),
          founded: page?.foundedYear,
          founders: founders.map((f) => ({
            name: f.name,
            role: localized(f, 'role', language),
          })),
          history: milestones.map((m) => ({
            when: m.year,
            what: localized(m, 'title', language),
          })),
        }),
      };
    }
    const [services, agency] = await Promise.all([
      this.prisma.ourService.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.agencyService.findMany({
        include: {
          universities: { select: { country: { select: { nameEn: true } } } },
        },
      }),
    ]);
    return {
      result: known({
        page: '/services',
        consultation: COMPANY.consultation,
        services: services.map((s) =>
          known({
            name: localized(s, 'title', language),
            about: localized(s, 'shortDesc', language),
            includes: localized(s, 'features', language),
          }),
        ),
        packages: agency.map((a) =>
          known({
            name: localized(a, 'name', language),
            for_universities_in: [
              ...new Set(a.universities.map((u) => u.country.nameEn)),
            ],
            packages: packages(a.tariffs, language),
          }),
        ),
      }),
    };
  }

  private async usd({ amount, currency }: Price): Promise<number | null> {
    const rate = (await this.catalog.rates())[currency.toUpperCase()];
    return rate ? amount / rate : null;
  }
}

/** Something the model did wrong and can put right. */
export class ToolError extends Error {}

const sameCountry = (names: string[], wanted: string) => {
  const search = simple(wanted);
  const other = ALSO_CALLED[search];
  return names.some((name) => {
    const own = simple(name ?? '');
    return own && (own === search || own === other);
  });
};

const findCountry = ({ countries }: Catalog, name: string) =>
  countries.find(
    (c) =>
      // The code from the address of a country page.
      String(c.code) === name.trim() ||
      sameCountry([c.name.en, c.name.ru, c.name.uz], name),
  );

const nothingIn = (name: string, { countries }: Catalog): Found => ({
  result: {
    total: 0,
    note: `We have no universities in ${name}. Countries we work with: ${countries
      .map((c) => c.name.en)
      .join(', ')}.`,
  },
});

function cheapest(programs: ProgramFacts[]): ProgramFacts | null {
  return programs.reduce<ProgramFacts | null>(
    (low, program) =>
      program.priceUsd !== null &&
      program.priceUsd < (low?.priceUsd ?? Infinity)
        ? program
        : low,
    null,
  );
}

/** Round after round, one of each group, until there are enough. */
export function spread<T>(
  list: T[],
  group: (item: T) => string,
  limit: number,
): T[] {
  const turn = new Map<string, number>();
  return list
    .map((item, index) => {
      const round = turn.get(group(item)) ?? 0;
      turn.set(group(item), round + 1);
      return { item, index, round };
    })
    .sort((a, b) => a.round - b.round || a.index - b.index)
    .slice(0, limit)
    .map(({ item }) => item);
}

const describePrice = (price: Price | null, usd: number | null) =>
  price
    ? `${price.amount} ${price.currency} a year${
        price.currency !== 'USD' && usd ? ` (about ${Math.round(usd)} USD)` : ''
      }`
    : 'on request';

const taughtIn = (program: ProgramFacts) =>
  program.otherLanguage ?? (program.english ? 'English' : 'not stated');

/** The programs of a level that `get_university` names. */
const listed = ({ programs }: UniversityFacts, level: string) =>
  programs.filter((p) => p.level === level).slice(0, 12);

function describeProgram(program: ProgramFacts) {
  const { start, rolling } = programFacts(program);
  return known({
    id: program.id,
    title: program.title,
    level: program.level,
    tuition: describePrice(program.price, program.priceUsd),
    with_scholarship:
      program.reduced && describePrice(program.reduced, program.reducedUsd),
    years: program.years,
    next_start: rolling
      ? 'any time'
      : start
        ? `${start.year}-${String(start.month).padStart(2, '0')}${
            start.state === 'unclear' ? ' (deadline to be confirmed)' : ''
          }`
        : 'on request',
    taught_in: taughtIn(program),
  });
}

function describeLevel(university: UniversityFacts, level: string) {
  const own = university.programs.filter((p) => p.level === level);
  if (!own.length) return null;
  const low = cheapest(own);
  return {
    level,
    count: own.length,
    tuition_from: low ? describePrice(low.price, low.priceUsd) : 'on request',
    some: listed(university, level).map((program) => ({
      id: program.id,
      title: program.title,
      // The same program is sometimes there in two languages.
      taught_in: taughtIn(program),
    })),
  };
}

function describeMatch(item: MatchItem, facts: ProgramFacts) {
  const { university: u, program } = item;
  return known({
    id: u.id,
    name: u.name,
    city: u.city,
    country: u.country,
    suits: item.suitability,
    wishes: item.wishes.map(({ key, note }) => `${key}: ${note}`),
    requirements_met: item.eligibility,
    requirements_estimated: item.estimate,
    standing: item.standing,
    not_met_yet: item.checks
      .filter(({ status }) => status !== 'met')
      .map(({ key, status, need, have }) => known({ key, status, need, have })),
    scholarship: u.hasFullScholarship
      ? 'full available'
      : u.hasScholarship
        ? 'available'
        : 'none listed',
    best_program: known({
      id: program.id,
      title: program.title,
      taught_in: taughtIn(facts),
      tuition: describePrice(facts.price, facts.priceUsd),
      with_scholarship:
        facts.reduced && describePrice(facts.reduced, facts.reducedUsd),
      years: program.years,
      next_start: program.rolling
        ? 'any time'
        : program.start &&
          `${program.start.year}-${String(program.start.month).padStart(2, '0')}`,
    }),
    other_programs_that_suit: item.more.map((p) => p.title),
  });
}

function universityCard(
  u: UniversityFacts,
  language: Language,
  programs = u.programs,
): UniversityCard {
  return {
    kind: 'university',
    id: u.id,
    name: u.name,
    logoUrl: u.logoUrl,
    photoUrl: u.photoUrl,
    country: u.country[language],
    city: u.city[language],
    hasScholarship: u.hasScholarship,
    hasFullScholarship: u.hasFullScholarship,
    priceFrom: cheapest(programs)?.price ?? null,
  };
}

function programCard(
  u: UniversityFacts,
  program: ProgramFacts,
  language: Language,
): ProgramCard {
  return {
    kind: 'program',
    ...programFacts(program),
    level: program.level,
    country: u.country[language],
    city: u.city[language],
    university: { id: u.id, name: u.name, logoUrl: u.logoUrl },
  };
}

function scholarshipCard(
  s: { id: string; title: string; amount: string; isFullScholarship: boolean },
  u: { id: string; name: string; logoUrl: string | null },
): ScholarshipCard {
  return {
    kind: 'scholarship',
    id: s.id,
    title: s.title.trim(),
    amount: s.amount,
    full: s.isFullScholarship,
    university: { id: u.id, name: u.name.trim(), logoUrl: u.logoUrl },
  };
}

/** Prices of our own help. A discount counts only while it runs. */
export function packages(
  tariffs: Prisma.JsonValue,
  language: Language,
  now = new Date(),
) {
  if (!Array.isArray(tariffs)) return [];
  return (tariffs as Record<string, any>[]).map((tariff) => {
    const percent = Number(tariff.discountPercentage) || 0;
    const until = tariff.discountDeadline
      ? new Date(tariff.discountDeadline)
      : null;
    const lines = (field: string) =>
      ((localized(tariff, field, language) as string[]) ?? []).map((line) =>
        plain(line, 300),
      );
    return known({
      name: plain(localized(tariff, 'title', language) as string),
      price: `${tariff.price} ${tariff.currency}`,
      discount:
        percent > 0 && (!until || until > now)
          ? `${percent}%${until ? ` until ${until.toISOString().slice(0, 10)}` : ''}`
          : null,
      includes: lines('services'),
      terms: lines('notes'),
    });
  });
}
