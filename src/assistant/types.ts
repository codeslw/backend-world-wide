import type { Price } from '../matching/facts';
import type { MatchedProgram } from '../matching/view';

/**
 * What the assistant can show as a clickable card. The model writes only
 * [[university:<id>]]; everything on the card comes from the catalog, so a
 * name, price or link on it is never made up.
 */

export interface UniversityCard {
  kind: 'university';
  id: string;
  name: string;
  logoUrl: string | null;
  photoUrl: string | null;
  country: string;
  city: string;
  hasScholarship: boolean;
  hasFullScholarship: boolean;
  /** The lowest known tuition for a year. */
  priceFrom: Price | null;
  /** How it fits this person, when that was worked out. */
  match?: {
    suitability: number | null;
    eligibility: number | null;
    program: MatchedProgram;
  };
}

export type ProgramCard = {
  kind: 'program';
  level: string;
  country: string;
  city: string;
  university: { id: string; name: string; logoUrl: string | null };
} & Omit<MatchedProgram, 'suitability' | 'eligibility'>;

export interface ScholarshipCard {
  kind: 'scholarship';
  id: string;
  title: string;
  amount: string;
  full: boolean;
  university: { id: string; name: string; logoUrl: string | null };
}

export type Card = UniversityCard | ProgramCard | ScholarshipCard;

/** One message as the visitor saw it. */
export interface TranscriptEntry {
  role: 'user' | 'assistant';
  text: string;
  /** What was found for it. Later answers may point to these cards as well. */
  cards?: Card[];
}

/** What a tool found: for the model to read, and cards it may show. */
export interface Found {
  result: unknown;
  cards?: Card[];
}

export type ErrorCode =
  | 'unavailable'
  | 'too_many'
  | 'refused'
  | 'conversation_full';

/** How a question ended. `stopped`: the visitor stopped it or left the page. */
export type Outcome = 'answered' | 'stopped' | ErrorCode;

/** The events of one answer, in the order the browser receives them. */
export type AssistantEvent =
  | { type: 'start'; conversationId: string }
  /** A tool is being used: the site says "Looking through universities…". */
  | { type: 'looking'; tool: string }
  | { type: 'cards'; cards: Card[] }
  | { type: 'text'; text: string }
  | { type: 'done' }
  | { type: 'error'; code: ErrorCode };
