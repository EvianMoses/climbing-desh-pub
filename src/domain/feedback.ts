import { isDayInRange, type DayKey, type DayRange } from './dates.ts';
import {
  DIFFICULTY_MAX,
  DIFFICULTY_MIN,
  NOTE_MAX_LENGTH,
  PERCENT_OPTIONS,
  type Percent,
} from './types.ts';

/** What the trainee fills in while confirming a workout (docs/SCREENS.md, T2). */
export interface FeedbackDraft {
  percent: number | null;
  difficulty: number | null;
  note: string;
  performedDay: DayKey | null;
}

export type FeedbackField = 'percent' | 'difficulty' | 'note' | 'performedDay';

export interface ValidFeedback {
  percent: Percent;
  difficulty: number;
  note?: string;
  performedDay: DayKey;
}

export function isPercent(value: number | null): value is Percent {
  return (PERCENT_OPTIONS as readonly number[]).includes(value as number);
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

/** Fields that are missing or invalid, in the order the trainee fills them. */
export function invalidFeedbackFields(draft: FeedbackDraft, range: DayRange): FeedbackField[] {
  const invalid: FeedbackField[] = [];
  if (!isPercent(draft.percent)) invalid.push('percent');
  if (!isDifficulty(draft.difficulty)) invalid.push('difficulty');
  if ((normalizeNote(draft.note) ?? '').length > NOTE_MAX_LENGTH) invalid.push('note');
  if (draft.performedDay === null || !isDayInRange(draft.performedDay, range)) {
    invalid.push('performedDay');
  }
  return invalid;
}

/** The validated feedback, or null if anything is invalid. */
export function toValidFeedback(draft: FeedbackDraft, range: DayRange): ValidFeedback | null {
  if (invalidFeedbackFields(draft, range).length > 0) return null;
  const note = normalizeNote(draft.note);
  return {
    percent: draft.percent as Percent,
    difficulty: draft.difficulty as number,
    ...(note === undefined ? {} : { note }),
    performedDay: draft.performedDay as DayKey,
  };
}
