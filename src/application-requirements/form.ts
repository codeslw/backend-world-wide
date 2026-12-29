import { randomUUID } from 'crypto';
import { documentTypeLabel } from './document-types';

export const FIELD_TYPES = [
  'text',
  'long_text',
  'number',
  'date',
  'email',
  'phone',
  'link',
  'choice',
  'choices',
  'yes_no',
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

/** One question of a requirement. */
export interface RequirementField {
  id: string;
  type: FieldType;
  label: string;
  hint: string | null;
  required: boolean;
  /** What can be picked, for `choice` and `choices`. */
  options: string[];
}

/** One file asked for: a listed document type, or a name typed by hand. */
export interface RequirementFileSlot {
  id: string;
  type: string | null;
  name: string | null;
  required: boolean;
}

/** A number stays text: digits of an account or card number must not round. */
export type Answer = string | boolean | string[];
export type Answers = Record<string, Answer>;

export const LIMITS = {
  title: 200,
  description: 4000,
  label: 300,
  fields: 40,
  options: 50,
  option: 200,
  fileSlots: 20,
  filesPerSlot: 10,
  text: 500,
  longText: 5000,
  perApplication: 100,
} as const;

/** What is wrong with an answer; the form words it for the reader. */
export type AnswerProblem = 'required' | 'invalid' | 'too_long';

export interface FieldInput {
  id?: string;
  type: FieldType;
  label: string;
  hint?: string | null;
  required?: boolean;
  options?: string[];
}

export interface FileSlotInput {
  id?: string;
  type?: string | null;
  name?: string | null;
  required?: boolean;
}

const clean = (value: string | null | undefined) => value?.trim() || null;
const hasOptions = (type: FieldType) => type === 'choice' || type === 'choices';

/** Raised for a form that can't be asked; the message is for the CRM's user. */
export class FormError extends Error {}

/**
 * An item keeps its id across an edit, so what was answered stays with it. An
 * id that isn't one of `known` (or is repeated) is replaced: ids are ours.
 */
function idKeeper(known: Iterable<string>) {
  const free = new Set(known);
  return (id: string | undefined) =>
    id && free.delete(id) ? id : randomUUID();
}

export function buildFields(
  input: FieldInput[],
  previous: RequirementField[] = [],
): RequirementField[] {
  const keep = idKeeper(previous.map((f) => f.id));
  return input.map((f) => {
    const label = clean(f.label);
    if (!label) throw new FormError('Every question needs a text');
    const options = hasOptions(f.type)
      ? [...new Set((f.options ?? []).map((o) => o.trim()).filter(Boolean))]
      : [];
    if (hasOptions(f.type) && options.length < 2) {
      throw new FormError('A choice question needs at least two options');
    }
    return {
      id: keep(f.id),
      type: f.type,
      label,
      hint: clean(f.hint),
      required: f.required ?? true,
      options,
    };
  });
}

export function buildFileSlots(
  input: FileSlotInput[],
  previous: RequirementFileSlot[] = [],
): RequirementFileSlot[] {
  const keep = idKeeper(previous.map((f) => f.id));
  return input.map((f) => {
    const type = clean(f.type);
    if (type && !documentTypeLabel(type)) {
      throw new FormError('Unknown document type');
    }
    // A listed type names itself, in the reader's language.
    const name = type ? null : clean(f.name);
    if (!type && !name) throw new FormError('Every file needs a name');
    return { id: keep(f.id), type, name, required: f.required ?? true };
  });
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function isDate(value: string): boolean {
  if (!DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

/** Only web links: a `javascript:` one would run where the team opens it. */
function webLink(value: string): string | null {
  try {
    const url = new URL(
      /^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`,
    );
    const web = url.protocol === 'http:' || url.protocol === 'https:';
    return web && url.hostname.includes('.') ? url.href : null;
  } catch {
    return null;
  }
}

type Checked = { value: Answer | null } | { problem: AnswerProblem };

function checkAnswer(field: RequirementField, raw: unknown): Checked {
  if (raw === undefined || raw === null) return { value: null };
  if (field.type === 'yes_no') {
    return typeof raw === 'boolean' ? { value: raw } : { problem: 'invalid' };
  }
  if (field.type === 'choices') {
    if (!Array.isArray(raw)) return { problem: 'invalid' };
    if (raw.some((v) => !field.options.includes(v))) {
      return { problem: 'invalid' };
    }
    // In the order the options are listed, each once.
    const picked = field.options.filter((o) => raw.includes(o));
    return { value: picked.length ? picked : null };
  }
  if (field.type === 'number') {
    const value = String(raw).trim().replace(',', '.');
    if (!value) return { value: null };
    return value.length <= 40 && /^-?\d+(\.\d+)?$/.test(value)
      ? { value }
      : { problem: 'invalid' };
  }
  if (typeof raw !== 'string') return { problem: 'invalid' };
  const value = raw.trim();
  if (!value) return { value: null };
  if (
    value.length > (field.type === 'long_text' ? LIMITS.longText : LIMITS.text)
  ) {
    return { problem: 'too_long' };
  }
  switch (field.type) {
    case 'choice':
      return field.options.includes(value) ? { value } : { problem: 'invalid' };
    case 'date':
      return isDate(value) ? { value } : { problem: 'invalid' };
    case 'email':
      return EMAIL.test(value) ? { value } : { problem: 'invalid' };
    case 'phone': {
      const digits = value.replace(/\D/g, '').length;
      return /^\+?[\d\s().-]+$/.test(value) && digits >= 7 && digits <= 15
        ? { value }
        : { problem: 'invalid' };
    }
    case 'link': {
      const link = webLink(value);
      return link ? { value: link } : { problem: 'invalid' };
    }
  }
  return { value };
}

/** Reads what was sent against the questions, and says what is wrong with it. */
export function checkAnswers(
  fields: RequirementField[],
  raw: Record<string, unknown>,
): { answers: Answers; problems: Record<string, AnswerProblem> } {
  const answers: Answers = {};
  const problems: Record<string, AnswerProblem> = {};
  for (const field of fields) {
    const own = Object.prototype.hasOwnProperty.call(raw, field.id);
    const checked = checkAnswer(field, own ? raw[field.id] : undefined);
    if ('problem' in checked) problems[field.id] = checked.problem;
    else if (checked.value !== null) answers[field.id] = checked.value;
    else if (field.required) problems[field.id] = 'required';
  }
  return { answers, problems };
}

/** The required file slots nothing was sent for. */
export function missingFiles(
  slots: RequirementFileSlot[],
  files: { slotId: string }[],
): Record<string, AnswerProblem> {
  const sent = new Set(files.map((f) => f.slotId));
  return Object.fromEntries(
    slots
      .filter((s) => s.required && !sent.has(s.id))
      .map((s) => [s.id, 'required' as const]),
  );
}
