import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  updateDoc,
  type Firestore,
} from 'firebase/firestore';
import { TEMPLATES, WORKOUT_TEXT_MAX_LENGTH } from '../domain/types.ts';
import { templateFrom, type TemplateRecord } from './records.ts';
import { requireText } from './validation.ts';

const NAME_MAX_LENGTH = 80;

/** All templates, sorted by name (docs/SCREENS.md, C5). */
export async function listTemplates(db: Firestore): Promise<TemplateRecord[]> {
  const snapshot = await getDocs(collection(db, TEMPLATES));
  return snapshot.docs.map(templateFrom).sort((a, b) => a.name.localeCompare(b.name, 'he'));
}

/** A new template, also from "save as template" while writing a workout (C3, ADR-013). */
export async function createTemplate(
  db: Firestore,
  input: { name: string; text: string },
): Promise<string> {
  const ref = await addDoc(collection(db, TEMPLATES), {
    name: requireText(input.name, NAME_MAX_LENGTH, 'Template name'),
    text: requireText(input.text, WORKOUT_TEXT_MAX_LENGTH, 'Template text'),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateTemplate(
  db: Firestore,
  id: string,
  changes: { name?: string; text?: string },
): Promise<void> {
  await updateDoc(doc(db, TEMPLATES, id), {
    ...(changes.name === undefined ? {} : { name: requireText(changes.name, NAME_MAX_LENGTH, 'Template name') }),
    ...(changes.text === undefined ? {} : { text: requireText(changes.text, WORKOUT_TEXT_MAX_LENGTH, 'Template text') }),
    updatedAt: serverTimestamp(),
  });
}

export async function deleteTemplate(db: Firestore, id: string): Promise<void> {
  await deleteDoc(doc(db, TEMPLATES, id));
}
