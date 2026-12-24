import {
  Timestamp,
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type DocumentSnapshot,
  type Firestore,
} from 'firebase/firestore';
import {
  allowedPerformedRange,
  isDayKey,
  israelDayKey,
  startOfIsraelDay,
  type DayKey,
} from '../domain/dates.ts';
import { invalidFeedbackFields, toValidFeedback, workoutLines, type FeedbackDraft } from '../domain/feedback.ts';
import { TRAINEES, WORKOUTS, WORKOUT_TEXT_MAX_LENGTH, type Author } from '../domain/types.ts';
import { DataError } from './errors.ts';
import { workoutFrom, type TraineeRecord, type WorkoutRecord } from './records.ts';
import { requireEmail, requireText } from './validation.ts';

export const TIMELINE_PAGE_SIZE = 20;

const traineeRef = (db: Firestore, email: string) => doc(db, TRAINEES, email);
const workoutsOf = (db: Firestore, email: string) => collection(db, TRAINEES, email, WORKOUTS);
const dayStart = (day: DayKey) => Timestamp.fromDate(startOfIsraelDay(day));
const today = (now: Date) => dayStart(israelDayKey(now));

export interface TimelinePage {
  /** Performed workouts, newest first. */
  done: WorkoutRecord[];
  /** Pass to getTimeline to load the page before this one; null when there is nothing older. */
  olderCursor: DocumentSnapshot | null;
}

/**
 * One page of a trainee's performed workouts, newest first (docs/SCREENS.md, T1 and C2).
 * The open workout is not part of it: read it with getOpenWorkout.
 */
export async function getTimeline(
  db: Firestore,
  traineeEmail: string,
  options: { pageSize?: number; olderThan?: DocumentSnapshot | null } = {},
): Promise<TimelinePage> {
  const pageSize = options.pageSize ?? TIMELINE_PAGE_SIZE;
  const workouts = workoutsOf(db, requireEmail(traineeEmail));
  // Only performed workouts have performedOn, so ordering by it leaves the open workout out.
  // One extra document tells whether an older page exists.
  const q = options.olderThan
    ? query(workouts, orderBy('performedOn', 'desc'), startAfter(options.olderThan), limit(pageSize + 1))
    : query(workouts, orderBy('performedOn', 'desc'), limit(pageSize + 1));
  const snapshot = await getDocs(q);
  const page = snapshot.docs.slice(0, pageSize);
  return {
    done: page.map(workoutFrom),
    olderCursor: snapshot.docs.length > pageSize ? page[page.length - 1] : null,
  };
}

/** The trainee's open workout, if any. */
export async function getOpenWorkout(
  db: Firestore,
  trainee: TraineeRecord,
): Promise<WorkoutRecord | null> {
  if (!trainee.openWorkoutId) return null;
  const snapshot = await getDoc(doc(workoutsOf(db, trainee.email), trainee.openWorkoutId));
  return snapshot.exists() ? workoutFrom(snapshot) : null;
}

/**
 * A coach writes a trainee's next workout (docs/SCREENS.md, C3). Fails if the trainee already has an
 * open workout (ADR-006): the rules check it too.
 */
export async function planWorkout(
  db: Firestore,
  author: Author,
  traineeEmail: string,
  input: { text: string; templateId?: string },
  now: Date = new Date(),
): Promise<string> {
  const email = requireEmail(traineeEmail);
  const text = requireText(input.text, WORKOUT_TEXT_MAX_LENGTH, 'Workout text');
  const ref = doc(workoutsOf(db, email));
  const batch = writeBatch(db);
  batch.set(ref, {
    kind: 'planned',
    text,
    status: 'open',
    ...(input.templateId ? { templateId: input.templateId } : {}),
    authorUid: author.uid,
    authorName: author.name,
    writtenOn: today(now),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(traineeRef(db, email), { openWorkoutId: ref.id });
  await batch.commit();
  return ref.id;
}

/** A coach edits the text of the open workout. It stays credited to whoever wrote it. */
export async function editOpenWorkout(
  db: Firestore,
  traineeEmail: string,
  workoutId: string,
  text: string,
): Promise<void> {
  await updateDoc(doc(workoutsOf(db, requireEmail(traineeEmail)), workoutId), {
    text: requireText(text, WORKOUT_TEXT_MAX_LENGTH, 'Workout text'),
    updatedAt: serverTimestamp(),
  });
}

/** A coach deletes the open workout, so a new one can be written. */
export async function deleteOpenWorkout(
  db: Firestore,
  traineeEmail: string,
  workoutId: string,
): Promise<void> {
  const email = requireEmail(traineeEmail);
  const batch = writeBatch(db);
  batch.delete(doc(workoutsOf(db, email), workoutId));
  batch.update(traineeRef(db, email), { openWorkoutId: null });
  await batch.commit();
}

/**
 * The trainee confirms their open workout (docs/SCREENS.md, T2). Checked here first, so the trainee
 * gets field-level errors; the rules check it all again.
 *
 * The returned promise settles only when the server acknowledges. Offline, the write is
 * already queued and the local cache already shows it done: the UI should not wait on it.
 */
export function confirmWorkout(
  db: Firestore,
  trainee: TraineeRecord,
  workout: WorkoutRecord,
  draft: FeedbackDraft,
  now: Date = new Date(),
): Promise<void> {
  if (workout.status !== 'open' || trainee.openWorkoutId !== workout.id) {
    throw new DataError('not-open', `Workout ${workout.id} is not ${trainee.email}'s open workout`);
  }
  const range = allowedPerformedRange(trainee, workout, now);
  const parts = workoutLines(workout.text).length;
  const feedback = toValidFeedback(draft, range, parts);
  if (!feedback) {
    throw new DataError('invalid-input', 'Invalid feedback', invalidFeedbackFields(draft, range, parts));
  }
  const performedOn = dayStart(feedback.performedDay);
  const batch = writeBatch(db);
  batch.update(doc(workoutsOf(db, trainee.email), workout.id), {
    status: 'done',
    performedOn,
    feedback: {
      percent: feedback.percent,
      difficulty: feedback.difficulty,
      lines: feedback.lines,
      confirmedAt: serverTimestamp(),
    },
  });
  batch.update(traineeRef(db, trainee.email), { openWorkoutId: null, lastPerformedOn: performedOn });
  return batch.commit();
}

/**
 * A coach enters a workout the trainee already did (docs/SCREENS.md, C9; ADR-017): done, no feedback.
 * Moves the trainee's last performed day forward if this one is later. Leaves any open workout alone.
 */
export async function enterPastWorkout(
  db: Firestore,
  author: Author,
  traineeEmail: string,
  input: { text: string; performedDay: DayKey; templateId?: string },
  now: Date = new Date(),
): Promise<string> {
  const email = requireEmail(traineeEmail);
  const text = requireText(input.text, WORKOUT_TEXT_MAX_LENGTH, 'Workout text');
  if (!isDayKey(input.performedDay) || input.performedDay > israelDayKey(now)) {
    throw new DataError('invalid-input', `Not a past day: ${input.performedDay}`);
  }
  const performedOn = dayStart(input.performedDay);
  const ref = doc(workoutsOf(db, email));
  await runTransaction(db, async (tx) => {
    const trainee = await tx.get(traineeRef(db, email));
    if (!trainee.exists()) throw new DataError('not-found', `No trainee ${email}`);
    const last = trainee.get('lastPerformedOn') as Timestamp | null;
    tx.set(ref, {
      kind: 'past',
      text,
      status: 'done',
      ...(input.templateId ? { templateId: input.templateId } : {}),
      authorUid: author.uid,
      authorName: author.name,
      writtenOn: today(now),
      performedOn,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (!last || last.toMillis() < performedOn.toMillis()) {
      tx.update(traineeRef(db, email), { lastPerformedOn: performedOn });
    }
  });
  return ref.id;
}

/**
 * Every trainee's workouts performed on or after `sinceDay`, for the statistics page (C6). Coaches
 * only. Always asks the server: the device may hold only some of them, and the numbers would be wrong.
 */
export async function listPerformedSince(db: Firestore, sinceDay: DayKey): Promise<WorkoutRecord[]> {
  const snapshot = await getDocsFromServer(
    query(collectionGroup(db, WORKOUTS), where('performedOn', '>=', dayStart(sinceDay))),
  );
  return snapshot.docs.map(workoutFrom);
}
