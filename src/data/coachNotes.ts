// Coaches' private notes about a trainee (docs/SCREENS.md, C8; ADR-015).
// Never call these from trainee screens: the rules refuse trainees anyway.

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import { COACH_NOTES, COACH_NOTE_MAX_LENGTH } from '../domain/types.ts';
import { byNewest, coachNoteFrom, type CoachNoteRecord } from './records.ts';
import { requireEmail, requireText } from './validation.ts';

/** Notes about one trainee, newest first. Sorted here, so no composite index is needed. */
export async function listCoachNotes(db: Firestore, traineeEmail: string): Promise<CoachNoteRecord[]> {
  const snapshot = await getDocs(
    query(collection(db, COACH_NOTES), where('traineeEmail', '==', requireEmail(traineeEmail))),
  );
  return snapshot.docs.map(coachNoteFrom).sort(byNewest);
}

export async function addCoachNote(
  db: Firestore,
  author: { email: string; name: string },
  traineeEmail: string,
  text: string,
): Promise<string> {
  const ref = await addDoc(collection(db, COACH_NOTES), {
    traineeEmail: requireEmail(traineeEmail),
    text: requireText(text, COACH_NOTE_MAX_LENGTH, 'Note'),
    authorEmail: requireEmail(author.email),
    authorName: author.name,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

/** Only the author can edit a note: the rules refuse anyone else. */
export async function updateCoachNote(db: Firestore, id: string, text: string): Promise<void> {
  await updateDoc(doc(db, COACH_NOTES, id), {
    text: requireText(text, COACH_NOTE_MAX_LENGTH, 'Note'),
    updatedAt: serverTimestamp(),
  });
}

export async function deleteCoachNote(db: Firestore, id: string): Promise<void> {
  await deleteDoc(doc(db, COACH_NOTES, id));
}
