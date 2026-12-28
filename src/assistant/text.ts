import type { Language } from '../matching/view';

const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu;

/** Rich text from the admin panel as plain lines, no longer than `limit`. */
export function plain(html: string | null | undefined, limit = 600): string {
  const text = (html ?? '')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/(p|div|h[1-6]|ul|ol|tr)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;/g, '’')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(EMOJI, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n[ \n]*/g, '\n')
    .trim();
  if (text.length <= limit) return text;
  const end = text.lastIndexOf(' ', limit);
  return `${text.slice(0, end > 0 ? end : limit)}…`;
}

/** `row.nameRu` and the like, English where a translation is missing. */
export function localized(
  row: object,
  field: string,
  language: Language,
): unknown {
  const suffix = language[0].toUpperCase() + language.slice(1);
  const value = row[field + suffix];
  const empty = Array.isArray(value) ? !value.length : !value;
  return empty ? row[`${field}En`] : value;
}

/**
 * Leaves out what is not known, so the model does not read "null" as an
 * answer. False and 0 stay.
 */
export function known<T extends object>(row: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(row).filter(
      ([, value]) =>
        value !== null &&
        value !== undefined &&
        value !== '' &&
        !(Array.isArray(value) && !value.length),
    ),
  ) as Partial<T>;
}

/** For comparing names: small letters without accents and punctuation. */
export const simple = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[‘’ʻʼ'`]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Every word of the search begins a word of the name, or it is the name's initials. */
export function named(name: string, search: string): boolean {
  const words = simple(name).split(' ');
  const wanted = simple(search).split(' ').filter(Boolean);
  if (!wanted.length) return false;
  if (wanted.every((w) => words.some((word) => word.startsWith(w)))) {
    return true;
  }
  const initials = (list: string[]) => list.map((word) => word[0]).join('');
  const small = new Set(['of', 'and', 'the', 'for', 'in', 'at', 'de', 'di']);
  const [short] = wanted;
  return (
    wanted.length === 1 &&
    short.length >= 3 &&
    [words, words.filter((word) => !small.has(word))]
      .map(initials)
      .some((letters) => letters === short)
  );
}
