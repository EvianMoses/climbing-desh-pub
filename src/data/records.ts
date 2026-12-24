// What the app works with: Firestore documents turned into plain objects with Dates.
// Pending server timestamps (a write not yet acknowledged) read as estimates, never null,
// except where noted.

import type { DocumentSnapshot, Timestamp } from 'firebase/firestore';
import type {
  Coach,
  CoachNote,
  LineFeedback,
  Template,
  Trainee,
  Workout,
  WorkoutKind,
  WorkoutStatus,
} from '../domain/types.ts';

const READ = { serverTimestamps: 'estimate' } as const;

function toDate(value: Timestamp | null | undefined): Date | null {
  return value ? value.toDate() : null;
}

function dataOf<T>(snapshot: DocumentSnapshot): T {
  const data = snapshot.data(READ);
  if (!data) throw new Error(`Missing document: ${snapshot.ref.path}`);
  return data as T;
}

export interface CoachRecord {
  email: string;
  name: string;
  manager: boolean;
  protected: boolean;
}

export function coachFrom(snapshot: DocumentSnapshot): CoachRecord {
  const d = dataOf<Coach>(snapshot);
  return {
    email: snapshot.id,
    name: d.name,
    manager: d.manager === true,
    protected: d.protected === true,
  };
}

export interface TraineeRecord {
  email: string;
  name: string;
  active: boolean;
  joinedOn: Date;
  lastPerformedOn: Date | null;
  openWorkoutId: string | null;
}

export function traineeFrom(snapshot: DocumentSnapshot): TraineeRecord {
  const d = dataOf<Trainee>(snapshot);
  return {
    email: snapshot.id,
    name: d.name,
    active: d.active,
    joinedOn: d.joinedOn.toDate(),
    lastPerformedOn: toDate(d.lastPerformedOn),
    openWorkoutId: d.openWorkoutId ?? null,
  };
}

export interface FeedbackRecord {
  percent: number;
  difficulty: number;
  /** For each line of the workout (ADR-028); null on workouts confirmed before it. */
  lines: LineFeedback[] | null;
  /** Only on workouts confirmed before ADR-028. */
  note?: string;
  confirmedAt: Date | null;
}

export interface WorkoutRecord {
  id: string;
  traineeEmail: string;
  kind: WorkoutKind;
  text: string;
  status: WorkoutStatus;
  templateId?: string;
  /** The coach who wrote it. */
  authorName: string;
  writtenOn: Date;
  performedOn: Date | null;
  /** Only on planned workouts the trainee confirmed. */
  feedback: FeedbackRecord | null;
  createdAt: Date | null;
  /** Written on this device and not on the server yet. */
  unsent: boolean;
}

export function workoutFrom(snapshot: DocumentSnapshot): WorkoutRecord {
  const d = dataOf<Workout>(snapshot);
  const traineeEmail = snapshot.ref.parent.parent?.id;
  if (!traineeEmail) throw new Error(`Not a workout: ${snapshot.ref.path}`);
  return {
    id: snapshot.id,
    traineeEmail,
    kind: d.kind,
    text: d.text,
    status: d.status,
    ...(d.templateId === undefined ? {} : { templateId: d.templateId }),
    authorName: d.authorName,
    writtenOn: d.writtenOn.toDate(),
    performedOn: toDate(d.performedOn),
    feedback: d.feedback
      ? {
          percent: d.feedback.percent,
          difficulty: d.feedback.difficulty,
          lines: d.feedback.lines ?? null,
          ...(d.feedback.note === undefined ? {} : { note: d.feedback.note }),
          confirmedAt: toDate(d.feedback.confirmedAt),
        }
      : null,
    createdAt: toDate(d.createdAt),
    unsent: snapshot.metadata.hasPendingWrites,
  };
}

export interface TemplateRecord {
  id: string;
  name: string;
  text: string;
  updatedAt: Date | null;
}

export function templateFrom(snapshot: DocumentSnapshot): TemplateRecord {
  const d = dataOf<Template>(snapshot);
  return { id: snapshot.id, name: d.name, text: d.text, updatedAt: toDate(d.updatedAt) };
}

export interface CoachNoteRecord {
  id: string;
  traineeEmail: string;
  text: string;
  authorEmail: string;
  authorName: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export function coachNoteFrom(snapshot: DocumentSnapshot): CoachNoteRecord {
  const d = dataOf<CoachNote>(snapshot);
  return {
    id: snapshot.id,
    traineeEmail: d.traineeEmail,
    text: d.text,
    authorEmail: d.authorEmail,
    authorName: d.authorName,
    createdAt: toDate(d.createdAt),
    updatedAt: toDate(d.updatedAt),
  };
}

/** Newest first; documents whose server time is still pending sort as newest. */
export function byNewest<T extends { createdAt: Date | null }>(a: T, b: T): number {
  if (a.createdAt === null || b.createdAt === null) {
    return (a.createdAt === null ? 0 : 1) - (b.createdAt === null ? 0 : 1);
  }
  return b.createdAt.getTime() - a.createdAt.getTime();
}
