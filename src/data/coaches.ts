import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  runTransaction,
  serverTimestamp,
  updateDoc,
  type Firestore,
} from 'firebase/firestore';
import { COACHES } from '../domain/types.ts';
import { DataError } from './errors.ts';
import { coachFrom, type CoachRecord } from './records.ts';
import { requireEmail, requireText } from './validation.ts';

const NAME_MAX_LENGTH = 80;

/** All coaches, sorted by name (docs/SCREENS.md, C7). */
export async function listCoaches(db: Firestore): Promise<CoachRecord[]> {
  const snapshot = await getDocs(collection(db, COACHES));
  return snapshot.docs.map(coachFrom).sort((a, b) => a.name.localeCompare(b.name, 'he'));
}

/** A manager adds a coach, who gets access at once (ADR-014). Managers are made only in the console. */
export async function addCoach(db: Firestore, input: { name: string; email: string }): Promise<string> {
  const email = requireEmail(input.email);
  const name = requireText(input.name, NAME_MAX_LENGTH, 'Name');
  const ref = doc(db, COACHES, email);
  await runTransaction(db, async (tx) => {
    if ((await tx.get(ref)).exists()) {
      throw new DataError('already-exists', `Coach already exists: ${email}`);
    }
    tx.set(ref, { name, email, createdAt: serverTimestamp() });
  });
  return email;
}

export async function renameCoach(db: Firestore, email: string, name: string): Promise<void> {
  await updateDoc(doc(db, COACHES, requireEmail(email)), {
    name: requireText(name, NAME_MAX_LENGTH, 'Name'),
  });
}

/** A manager removes a coach, who loses access at once. The rules refuse the protected coach and oneself. */
export async function removeCoach(db: Firestore, email: string): Promise<void> {
  await deleteDoc(doc(db, COACHES, requireEmail(email)));
}
