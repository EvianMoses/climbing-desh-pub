// Live versions of the reads. They answer from the device's cache first, so the app works with bad
// reception, and show what was just written at once, before the server has it.

import {
  collection,
  collectionGroup,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  type DocumentSnapshot,
  type Firestore,
  type Query,
  type Unsubscribe,
} from 'firebase/firestore';
import { COACHES, COACH_NOTES, TEMPLATES, TRAINEES, WORKOUTS } from '../domain/types.ts';
import {
  byNewest,
  coachFrom,
  coachNoteFrom,
  templateFrom,
  traineeFrom,
  workoutFrom,
  type CoachNoteRecord,
  type CoachRecord,
  type TemplateRecord,
  type TraineeRecord,
  type WorkoutRecord,
} from './records.ts';

type OnError = (error: Error) => void;

function watchList<T>(
  source: Query,
  read: (snapshot: DocumentSnapshot) => T,
  order: (a: T, b: T) => number,
  next: (items: T[]) => void,
  onError: OnError,
): Unsubscribe {
  return onSnapshot(source, (s) => next(s.docs.map(read).sort(order)), onError);
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'he');

// The lists below are for coaches only: the rules refuse anyone else.

/** All trainees, archived included, by name. */
export function watchTrainees(
  db: Firestore,
  next: (trainees: TraineeRecord[]) => void,
  onError: OnError,
): Unsubscribe {
  return watchList(collection(db, TRAINEES), traineeFrom, byName, next, onError);
}

export function watchTemplates(
  db: Firestore,
  next: (templates: TemplateRecord[]) => void,
  onError: OnError,
): Unsubscribe {
  return watchList(collection(db, TEMPLATES), templateFrom, byName, next, onError);
}

export function watchCoaches(
  db: Firestore,
  next: (coaches: CoachRecord[]) => void,
  onError: OnError,
): Unsubscribe {
  return watchList(collection(db, COACHES), coachFrom, byName, next, onError);
}

/** Every trainee's open workout. */
export function watchOpenWorkouts(
  db: Firestore,
  next: (workouts: WorkoutRecord[]) => void,
  onError: OnError,
): Unsubscribe {
  const open = query(collectionGroup(db, WORKOUTS), where('status', '==', 'open'));
  return watchList(open, workoutFrom, byNewest, next, onError);
}

/**
 * Private notes about one trainee, newest first. Null when the device has none and the server has
 * not been asked: there may be notes. Never call this from a trainee's screen (ADR-015).
 */
export function watchCoachNotes(
  db: Firestore,
  traineeEmail: string,
  next: (notes: CoachNoteRecord[] | null) => void,
  onError: OnError,
): Unsubscribe {
  const about = query(collection(db, COACH_NOTES), where('traineeEmail', '==', traineeEmail));
  return onSnapshot(
    about,
    { includeMetadataChanges: true }, // so the server's "there are none" arrives too
    (s) => next(s.empty && s.metadata.fromCache ? null : s.docs.map(coachNoteFrom).sort(byNewest)),
    (error) => {
      next(null);
      onError(error);
    },
  );
}

export function watchTrainee(
  db: Firestore,
  email: string,
  next: (trainee: TraineeRecord | null) => void,
  onError: OnError,
): Unsubscribe {
  return onSnapshot(doc(db, TRAINEES, email), (s) => next(s.exists() ? traineeFrom(s) : null), onError);
}

export function watchWorkout(
  db: Firestore,
  email: string,
  workoutId: string,
  next: (workout: WorkoutRecord | null) => void,
  onError: OnError,
): Unsubscribe {
  return onSnapshot(
    doc(db, TRAINEES, email, WORKOUTS, workoutId),
    { includeMetadataChanges: true }, // so `unsent` clears when the server has it
    (s) => next(s.exists() ? workoutFrom(s) : null),
    onError,
  );
}

export interface LiveTimeline {
  /** The latest performed workouts, oldest first: the order they are shown in. */
  done: WorkoutRecord[];
  hasOlder: boolean;
}

export function watchTimeline(
  db: Firestore,
  email: string,
  count: number,
  next: (timeline: LiveTimeline) => void,
  onError: OnError,
): Unsubscribe {
  // One extra document tells whether older workouts exist.
  const latest = query(
    collection(db, TRAINEES, email, WORKOUTS),
    orderBy('performedOn', 'desc'),
    limit(count + 1),
  );
  return onSnapshot(
    latest,
    { includeMetadataChanges: true },
    (s) => {
      next({
        done: s.docs.slice(0, count).reverse().map(workoutFrom),
        hasOlder: s.docs.length > count,
      });
    },
    onError,
  );
}
