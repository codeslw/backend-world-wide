import type { Level, Term } from './answers';
import type { Requirement } from './requirements';

/** A university and its programs, reduced to what matching looks at. */

export interface Names {
  en: string;
  ru: string;
  uz: string;
}

export interface Price {
  amount: number;
  currency: string;
}

export interface ProgramFacts {
  id: string;
  slug: string | null;
  title: string;
  universityId: string;
  level: Level;
  /** Faculty slug; guessed from the title where the catalog has none. */
  field: string | null;
  facultyId: string | null;
  /** A year of tuition, whatever period the university quotes. Null: on request. */
  price: Price | null;
  priceUsd: number | null;
  /** The same with the scholarship the university publishes. */
  reduced: Price | null;
  reducedUsd: number | null;
  years: number | null;
  /** Taught in a language other than English. */
  otherLanguage: string | null;
  /** The catalog says English; false also when it names no language. */
  english?: boolean;
  starts: { term: Term; month: number; state: 'open' | 'unclear' }[];
  rolling: boolean;
  requirement: Requirement;
}

export interface UniversityFacts {
  id: string;
  name: string;
  photoUrl: string | null;
  logoUrl: string | null;
  countryCode: number;
  country: Names;
  city: Names;
  type: string | null;
  established: number | null;
  isRecommended: boolean;
  hasScholarship: boolean;
  hasFullScholarship: boolean;
  /** Takes students without a language certificate. */
  noCertificate: boolean;
  applicationFee: Price | null;
  programs: ProgramFacts[];
}

export interface Catalog {
  universities: UniversityFacts[];
  faculties: { id: string; slug: string; name: Names; programs: number }[];
  countries: { code: number; name: Names; universities: number }[];
  programs: number;
  builtAt: Date;
}
