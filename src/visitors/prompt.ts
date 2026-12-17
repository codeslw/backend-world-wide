/**
 * Whether the quick form may open by itself.
 *
 * It is offered once. Whoever puts it off is asked again a week later and once
 * more after a month, then never: the buttons on the site are always there.
 * Closing the page with the form open counts as putting it off.
 */

const DAY = 24 * 60 * 60 * 1000;
const PAUSES = [7 * DAY, 30 * DAY];

export interface PromptHistory {
  quizShownAt: Date | null;
  quizCompletedAt: Date | null;
  quizDismissedAt: Date | null;
  quizDismissals: number;
}

/** Shown, and neither finished nor put off since. */
export const wasAbandoned = (history: PromptHistory) =>
  history.quizShownAt !== null &&
  history.quizCompletedAt === null &&
  (history.quizDismissedAt === null ||
    history.quizDismissedAt < history.quizShownAt);

export function mayPrompt(history: PromptHistory, now: Date): boolean {
  if (history.quizCompletedAt) return false;
  const abandoned = wasAbandoned(history);
  const refusals = history.quizDismissals + (abandoned ? 1 : 0);
  if (refusals === 0) return true;
  const pause = PAUSES[refusals - 1];
  const last = abandoned ? history.quizShownAt! : history.quizDismissedAt;
  return (
    pause !== undefined &&
    last !== null &&
    now.getTime() - last.getTime() >= pause
  );
}
