import type { Level } from './answers';
import type { Check, Eligibility } from './eligibility';
import type { Names, Price, ProgramFacts } from './facts';
import type { Insight } from './insights';
import type { ProgramMatch, UniversityMatch } from './match';
import type { Wish } from './suitability';

/** What the site receives. Texts are codes; the site has the words. */

export type Language = keyof Names;
export const languageOf = (header: string | undefined): Language => {
  const [first] = (header ?? '').toLowerCase().split(/[-,;]/);
  return first === 'ru' || first === 'en' ? first : 'uz';
};

export interface MatchedProgram {
  id: string;
  slug: string | null;
  title: string;
  /** A year of tuition. Null: on request. */
  price: Price | null;
  /** The same with the university's published scholarship. */
  reduced: Price | null;
  years: number | null;
  /** The nearest start one can still apply for. */
  start: {
    year: number;
    month: number;
    state: 'open' | 'unclear';
  } | null;
  rolling: boolean;
  suitability: number | null;
  eligibility: number | null;
}

export interface MatchDetails {
  suitability: number | null;
  wishes: Omit<Wish, 'weight'>[];
  eligibility: number | null;
  estimate: boolean;
  standing: Eligibility['standing'];
  checks: Omit<Check, 'weight'>[];
}

export interface MatchItem extends MatchDetails {
  university: {
    id: string;
    name: string;
    photoUrl: string | null;
    logoUrl: string | null;
    countryCode: number;
    country: string;
    city: string;
    type: string | null;
    established: number | null;
    isRecommended: boolean;
    hasScholarship: boolean;
    hasFullScholarship: boolean;
    noCertificate: boolean;
    applicationFee: Price | null;
  };
  /** The program both percentages belong to. */
  program: MatchedProgram;
  /** Up to three more that suit. */
  more: MatchedProgram[];
  /** Programs of the level: those that suit, and all. */
  fitting: number;
  programs: number;
  foundation: boolean;
}

export interface MatchList {
  level: Level;
  /** Universities with programs of the level. */
  total: number;
  /** Universities that suit, and those of them whose requirements are met. */
  fits: number;
  ready: number;
  /** Those that suit, the best first; then the closest others. */
  items: MatchItem[];
  insights: Insight[];
}

export function programView({
  program,
  suitability,
  eligibility,
}: ProgramMatch): MatchedProgram {
  return {
    ...programFacts(program),
    suitability: suitability.percent,
    eligibility: eligibility.percent,
  };
}

export function programFacts(program: ProgramFacts) {
  const [start] = [...program.starts].sort(
    (a, b) =>
      Number(a.state === 'unclear') - Number(b.state === 'unclear') ||
      yearOf(a) - yearOf(b) ||
      a.month - b.month,
  );
  return {
    id: program.id,
    slug: program.slug,
    title: program.title,
    price: program.price,
    reduced: program.reduced,
    years: program.years,
    start: start
      ? { year: yearOf(start), month: start.month, state: start.state }
      : null,
    rolling: program.rolling,
  };
}

/** December belongs to the spring term of the next year. */
const yearOf = ({ term, month }: ProgramFacts['starts'][number]) =>
  month === 12 ? term.year - 1 : term.year;

export function detailsView({
  suitability,
  eligibility,
}: ProgramMatch): MatchDetails {
  return {
    suitability: suitability.percent,
    wishes: suitability.wishes.map(({ key, note, score }) => ({
      key,
      note,
      score,
    })),
    eligibility: eligibility.percent,
    estimate: eligibility.estimate,
    standing: eligibility.standing,
    // How much each counts is our business.
    checks: eligibility.checks.map(
      ({ key, status, score, source, note, need, have }) => ({
        key,
        status,
        score,
        source,
        note,
        need,
        have,
      }),
    ),
  };
}

export function matchView(
  match: UniversityMatch,
  language: Language,
  isFitting: (program: ProgramMatch) => boolean,
): MatchItem {
  const { university, best, programs } = match;
  return {
    university: {
      id: university.id,
      name: university.name,
      photoUrl: university.photoUrl,
      logoUrl: university.logoUrl,
      countryCode: university.countryCode,
      country: university.country[language],
      city: university.city[language],
      type: university.type,
      established: university.established,
      isRecommended: university.isRecommended,
      hasScholarship: university.hasScholarship,
      hasFullScholarship: university.hasFullScholarship,
      noCertificate: university.noCertificate,
      applicationFee: university.applicationFee,
    },
    ...detailsView(best),
    program: programView(best),
    more: programs.slice(1).filter(isFitting).slice(0, 3).map(programView),
    fitting: match.fitting,
    programs: programs.length,
    foundation: match.foundation,
  };
}
