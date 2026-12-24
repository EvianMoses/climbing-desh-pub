import { isDayInRange, type DayKey, type DayRange } from './dates.ts';
import { DIFFICULTY_MAX, DIFFICULTY_MIN, NOTE_MAX_LENGTH, type LineFeedback } from './types.ts';

// The trainee's feedback (docs/SCREENS.md, T2; ADR-028): for each line of the workout, whether they did it
// and an optional note; then the overall difficulty and the day.

/** The parts of a workout: its lines that are not empty, in order. The feedback follows them. */
export function workoutLines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

export interface LineDraft {
  done: boolean;
  note: string;
}

/** What the trainee fills in while confirming a workout. */
export interface FeedbackDraft {
  lines: LineDraft[];
  difficulty: number | null;
  performedDay: DayKey | null;
}

export type FeedbackField = 'lines' | 'difficulty' | 'note' | 'performedDay';

export interface ValidFeedback {
  /** How many of the lines were done, in percent. Only for the ring and the statistics. */
  percent: number;
  difficulty: number;
  lines: LineFeedback[];
  performedDay: DayKey;
}

export function isDifficulty(value: number | null): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= DIFFICULTY_MIN &&
    value <= DIFFICULTY_MAX
  );
}

/** Trimmed note, or undefined when empty. Length counts UTF-16 units, like a textarea's maxLength. */
export function normalizeNote(note: string): string | undefined {
  const trimmed = note.trim();
  return trimmed === '' ? undefined : trimmed;
}

/** The share of the lines that were done, as a whole percent. */
export function percentDone(lines: { done: boolean }[]): number {
  if (lines.length === 0) return 0;
  return Math.round((100 * lines.filter((line) => line.done).length) / lines.length);
}

/** Fields that are missing or invalid, in the order the trainee fills them. `parts` is the number of lines. */
export function invalidFeedbackFields(draft: FeedbackDraft, range: DayRange, parts: number): FeedbackField[] {
  const invalid: FeedbackField[] = [];
  if (parts === 0 || draft.lines.length !== parts) invalid.push('lines');
  if (draft.lines.some((line) => (normalizeNote(line.note) ?? '').length > NOTE_MAX_LENGTH)) invalid.push('note');
  if (!isDifficulty(draft.difficulty)) invalid.push('difficulty');
  if (draft.performedDay === null || !isDayInRange(draft.performedDay, range)) {
    invalid.push('performedDay');
  }
  return invalid;
}

/** The validated feedback, or null if anything is invalid. */
export function toValidFeedback(draft: FeedbackDraft, range: DayRange, parts: number): ValidFeedback | null {
  if (invalidFeedbackFields(draft, range, parts).length > 0) return null;
  const lines = draft.lines.map(({ done, note }) => {
    const kept = normalizeNote(note);
    return kept === undefined ? { done } : { done, note: kept };
  });
  return {
    percent: percentDone(lines),
    difficulty: draft.difficulty as number,
    lines,
    performedDay: draft.performedDay as DayKey,
  };
}
