import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  serverTimestamp,
  updateDoc,
  type Firestore,
} from 'firebase/firestore';
import { israelDayKey, startOfIsraelDay } from '../domain/dates.ts';
import { TRAINEES } from '../domain/types.ts';
import { DataError } from './errors.ts';
import { traineeFrom, type TraineeRecord } from './records.ts';
import { requireEmail, requireText } from './validation.ts';

const NAME_MAX_LENGTH = 80;

/** All trainees, archived included, sorted by name. */
export async function listTrainees(db: Firestore): Promise<TraineeRecord[]> {
  const snapshot = await getDocs(collection(db, TRAINEES));
  return snapshot.docs.map(traineeFrom).sort((a, b) => a.name.localeCompare(b.name, 'he'));
}

export async function getTrainee(db: Firestore, email: string): Promise<TraineeRecord | null> {
  const snapshot = await getDoc(doc(db, TRAINEES, requireEmail(email)));
  return snapshot.exists() ? traineeFrom(snapshot) : null;
}

/** Adds a trainee (docs/SCREENS.md, C4). Refuses an email that is already a trainee, so history is never overwritten. */
export async function addTrainee(
  db: Firestore,
  input: { name: string; email: string },
  now: Date = new Date(),
): Promise<string> {
  const email = requireEmail(input.email);
  const name = requireText(input.name, NAME_MAX_LENGTH, 'Name');
  const ref = doc(db, TRAINEES, email);
  await runTransaction(db, async (tx) => {
    if ((await tx.get(ref)).exists()) {
      throw new DataError('already-exists', `Trainee already exists: ${email}`);
    }
    tx.set(ref, {
      name,
      email,
      active: true,
      joinedOn: Timestamp.fromDate(startOfIsraelDay(israelDayKey(now))),
      lastPerformedOn: null,
      openWorkoutId: null,
      createdAt: serverTimestamp(),
    });
  });
  return email;
}

/** Renames a trainee, or moves them to or from the archive. */
export async function updateTrainee(
  db: Firestore,
  email: string,
  changes: { name?: string; active?: boolean },
): Promise<void> {
  const update: { name?: string; active?: boolean } = {};
  if (changes.name !== undefined) update.name = requireText(changes.name, NAME_MAX_LENGTH, 'Name');
  if (changes.active !== undefined) update.active = changes.active;
  await updateDoc(doc(db, TRAINEES, requireEmail(email)), update);
}

/** Deletes a trainee who has no history (to fix a mistyped email). The rules refuse anyone else. */
export async function deleteTraineeWithoutHistory(db: Firestore, email: string): Promise<void> {
  await deleteDoc(doc(db, TRAINEES, requireEmail(email)));
}
