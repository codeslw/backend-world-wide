import { z } from 'zod';
import {
  CEFR_LEVELS,
  EDUCATIONS,
  ENGLISH_TESTS,
  EXAMS,
  LEVELS,
  SCHOLARSHIP_WISHES,
  SEASONS,
} from '../matching/answers';

/**
 * What the assistant can look up. Everything here is public on the site already:
 * applications, students, chats and accounts are not reachable from here, and
 * nothing here can change anything.
 */

const countryName = z
  .string()
  .max(60)
  .describe('Country name in English, for example "Germany"');
const fieldSlug = z
  .string()
  .max(60)
  .describe('Field slug from the list in your instructions');
const id = z.string().max(80);
const money = z.object({
  amount: z.number().positive().max(1e12),
  currency: z
    .string()
    .length(3)
    .describe('ISO code as the visitor said it: USD, EUR, UZS, RUB, …'),
});
const count = (most: number, usual: number) =>
  z.number().int().min(1).max(most).default(usual);

export const TOOLS = {
  recommend_universities: {
    description:
      'Universities that suit this visitor, best first, from the matching engine of the site. Use it whenever somebody wants a suggestion or a choice for themselves. Pass only what the visitor told you or what is in quick_form; leave everything else out. Each result has "suits" (how well it fits the wishes, percent), "requirements_met" (percent), the best program there and what is still missing. If signed_in is true, grades and certificates in their profile are counted as well.',
    schema: z.object({
      education: z
        .enum(EDUCATIONS)
        .optional()
        .describe('What they have now; SCHOOL means finished school'),
      level: z.enum(LEVELS).optional().describe('What they want to study for'),
      fields: z.array(fieldSlug).min(1).max(5).optional(),
      countries: z
        .array(countryName)
        .min(1)
        .max(40)
        .optional()
        .describe('Only the countries they named; leave out for anywhere'),
      budget: money
        .optional()
        .describe('The most they would pay for ONE YEAR of tuition'),
      scholarship: z.enum(SCHOLARSHIP_WISHES).optional(),
      start: z
        .object({ year: z.number().int(), season: z.enum(SEASONS) })
        .optional(),
      grade: z
        .object({
          value: z.number().positive(),
          scale: z.union([z.literal(5), z.literal(100), z.literal(4)]),
        })
        .optional()
        .describe('Average grade and the scale it is on'),
      english: z
        .union([
          z.object({ test: z.enum(ENGLISH_TESTS), score: z.number() }),
          z.object({ level: z.enum(CEFR_LEVELS) }),
        ])
        .optional()
        .describe(
          'A certificate, or the level they estimate themselves. No English at all is level A1',
        ),
      exams: z
        .partialRecord(z.enum(EXAMS), z.number())
        .optional()
        .describe('Scores, for example {"SAT": 1250}'),
      limit: count(10, 6),
    }),
  },
  search_universities: {
    description:
      'Find universities by name, country, city or property. For questions such as "which universities do you have in Italy" or to get the id of a university somebody names. Names are stored in English: translate or transliterate first. Initials work too ("BSBI").',
    schema: z.object({
      name: z.string().max(120).optional(),
      country: countryName.optional(),
      city: z.string().max(60).optional().describe('In English'),
      level: z.enum(LEVELS).optional(),
      field: fieldSlug.optional(),
      with_scholarship: z.boolean().optional(),
      without_language_certificate: z
        .boolean()
        .optional()
        .describe('Only those that take students without one'),
      sort: z.enum(['usual', 'cheapest']).default('usual'),
      limit: count(15, 8),
    }),
  },
  get_university: {
    description:
      'Everything about one university: description, programs and prices, scholarships, entry requirements, rankings, accreditations, campuses, and what our own help with it costs.',
    schema: z.object({ university_id: id }),
  },
  search_programs: {
    description:
      'Find study programs by title, field, level, country, university or price. Titles are in English, so search in English with one or two key words ("nursing", "computer science").',
    schema: z.object({
      title: z.string().max(120).optional(),
      university_id: id.optional(),
      field: fieldSlug.optional(),
      level: z.enum(LEVELS).optional(),
      country: countryName.optional(),
      max_tuition: money.optional().describe('For one year'),
      sort: z.enum(['usual', 'cheapest']).default('usual'),
      limit: count(15, 8),
    }),
  },
  get_program: {
    description:
      'One program in full: tuition, extra costs, duration, start dates and application deadlines, entry requirements, documents, what is taught and careers.',
    schema: z.object({ program_id: id }),
  },
  get_country: {
    description:
      'What it is like to study in a country: living costs, rent, visa, proof of funds, working while studying and afterwards, language tests, food, safety, and how many universities we have there.',
    schema: z.object({
      country: countryName.describe(
        'Name in English, or the code from /destinations/<code>',
      ),
    }),
  },
  search_scholarships: {
    description:
      'Scholarships with amounts and conditions. Give scholarship_id for the full text of one of them.',
    schema: z.object({
      scholarship_id: id.optional(),
      university_id: id.optional(),
      country: countryName.optional(),
      only_full: z
        .boolean()
        .optional()
        .describe('Only those that cover the whole tuition'),
      limit: count(15, 8),
    }),
  },
  get_company_info: {
    description:
      'About Worldwide Consulting itself: contacts and office, services and packages with prices and refund terms, how admission through us works, history.',
    schema: z.object({
      topic: z.enum(['contacts', 'services_and_prices', 'process', 'about']),
    }),
  },
} as const;

export type ToolName = keyof typeof TOOLS;
export type ToolInput<T extends ToolName> = z.output<
  (typeof TOOLS)[T]['schema']
>;

/** As the API wants them. The order never changes: the prompt cache starts here. */
export const TOOL_DEFINITIONS = Object.entries(TOOLS).map(
  ([name, { description, schema }]) => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { $schema, ...input_schema } = z.toJSONSchema(schema, {
      io: 'input',
    });
    return {
      name,
      description,
      input_schema: input_schema as { type: 'object' },
    };
  },
);
