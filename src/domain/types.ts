import type { Timestamp } from 'firebase/firestore';

// Data model. Described in docs/DECISIONS.md; enforced in firestore.rules.

export const COACHES = 'coaches';
export const TRAINEES = 'trainees';
export const WORKOUTS = 'workouts';
export const TEMPLATES = 'templates';
export const COACH_NOTES = 'coachNotes';

/** Limits. firestore.rules repeats them: keep both in sync. */
export const DIFFICULTY_MIN = 1;
export const DIFFICULTY_MAX = 5;
export const NOTE_MAX_LENGTH = 200;
export const WORKOUT_TEXT_MAX_LENGTH = 5000;
export const COACH_NOTE_MAX_LENGTH = 2000;

/**
 * coaches/{email}: the document id is the coach's Gmail address in lower case.
 * Managers add and remove coaches in the app (ADR-014). Both flags are set only in the
 * Firebase console. A `protected` coach can never be removed, so somebody always has access.
 */
export interface Coach {
  name: string;
  email: string;
  manager?: boolean;
  protected?: boolean;
  createdAt: Timestamp;
}

/** trainees/{email}: the document id is the trainee's Gmail address in lower case (ADR-012). */
export interface Trainee {
  name: string;
  email: string;
  active: boolean;
  /** Start of the Israel day the trainee was added. Lower bound for the first workout's date. */
  joinedOn: Timestamp;
  /** Start of the Israel day of the latest performed workout. */
  lastPerformedOn: Timestamp | null;
  /** The single open workout, if any (ADR-006). */
  openWorkoutId: string | null;
  createdAt: Timestamp;
}

/**
 * planned: written ahead by a coach, confirmed later by the trainee with feedback.
 * past:    a workout the trainee already did, entered afterwards by a coach; no feedback (ADR-017).
 */
export type WorkoutKind = 'planned' | 'past';
export type WorkoutStatus = 'open' | 'done';

/** One line of the workout, as the trainee reported it (ADR-028). */
export interface LineFeedback {
  done: boolean;
  note?: string;
}

/** Set by the trainee when confirming a planned workout. Final once sent (ADR-018). */
export interface Feedback {
  /** 0–100, worked out from `lines`. Before ADR-028 the trainee chose 25, 50, 75 or 100. */
  percent: number;
  difficulty: number;
  /** One entry for each line of the text that is not empty, in order (ADR-028). */
  lines?: LineFeedback[];
  /** One note for the whole workout: only on workouts confirmed before ADR-028. */
  note?: string;
  /** Server time of the confirmation. */
  confirmedAt: Timestamp;
}

/** The coach writing a workout, as saved on it. */
export interface Author {
  uid: string;
  name: string;
}

/** trainees/{email}/workouts/{id} */
export interface Workout {
  kind: WorkoutKind;
  text: string;
  status: WorkoutStatus;
  /** The template the text started from, if any. */
  templateId?: string;
  /**
   * The coach who wrote it, with their name at the time (ADR-022). The account id and not the
   * email: trainees can read their workouts, and a coach's address is not theirs to see.
   */
  authorUid: string;
  authorName: string;
  /** Start of the Israel day the coach wrote it. A planned workout cannot be performed before it (ADR-016). */
  writtenOn: Timestamp;
  /** Start of the Israel day it was performed. Set once the workout is done. */
  performedOn?: Timestamp;
  /** Only on planned workouts the trainee confirmed. */
  feedback?: Feedback;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/** templates/{id} */
export interface Template {
  name: string;
  text: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/**
 * coachNotes/{id}: coaches' private notes about a trainee (ADR-015).
 * Deliberately a top-level collection, outside trainees/{email}, so no trainee rule can reach it.
 */
export interface CoachNote {
  traineeEmail: string;
  text: string;
  authorEmail: string;
  authorName: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
