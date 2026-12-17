import { isDeepStrictEqual } from 'util';
import type { PreferenceAnswers } from '../matching/answers';

/**
 * What becomes of the answers a person gave before signing in.
 *
 * - `move`: the account has none, so it gets them.
 * - `drop`: there is nothing new in them, or only a beginning against the
 *   account's finished form.
 * - `merge`: the account's form was never finished; the newer words count.
 * - `ask`: both are finished and say different things. Only the person knows
 *   which is right.
 */
export type HandOver = 'move' | 'drop' | 'merge' | 'ask';

export interface SavedAnswers {
  answers: PreferenceAnswers;
  completedAt: Date | null;
}

const isEmpty = ({ answers }: SavedAnswers) =>
  Object.keys(answers).length === 0;

export function handOver(
  device: SavedAnswers,
  account: SavedAnswers | null,
): HandOver {
  if (isEmpty(device)) return 'drop';
  if (!account || isEmpty(account)) return 'move';
  if (isDeepStrictEqual(device.answers, account.answers)) return 'drop';
  if (!account.completedAt) return 'merge';
  return device.completedAt ? 'ask' : 'drop';
}
