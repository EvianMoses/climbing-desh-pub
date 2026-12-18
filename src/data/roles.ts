import { doc, getDoc, getDocFromCache, type Firestore } from 'firebase/firestore';
import { COACHES, TRAINEES, normalizeEmail } from '../domain/types.ts';
import { coachFrom, traineeFrom, type CoachRecord, type TraineeRecord } from './records.ts';

export type Role =
  | { kind: 'coach'; coach: CoachRecord }
  | { kind: 'trainee'; trainee: TraineeRecord }
  | { kind: 'none'; email: string };

/**
 * Who the signed-in person is. A coach entry wins over a trainee
 * entry. `none` shows the "email not registered" screen (P2), with the exact email.
 */
export async function resolveRole(db: Firestore, signedInEmail: string): Promise<Role> {
  const email = normalizeEmail(signedInEmail);
  const coach = await getDoc(doc(db, COACHES, email));
  if (coach.exists()) return { kind: 'coach', coach: coachFrom(coach) };
  const trainee = await getDoc(doc(db, TRAINEES, email));
  if (trainee.exists()) return { kind: 'trainee', trainee: traineeFrom(trainee) };
  return { kind: 'none', email };
}

/**
 * The same, from what this device already has, so the app opens at once and with no reception.
 * Null when the device does not know. The server still decides what can be read or written.
 */
export async function rememberedRole(db: Firestore, signedInEmail: string): Promise<Role | null> {
  const email = normalizeEmail(signedInEmail);
  const saved = (collection: string) => getDocFromCache(doc(db, collection, email)).catch(() => null);
  const coach = await saved(COACHES);
  if (coach?.exists()) return { kind: 'coach', coach: coachFrom(coach) };
  const trainee = await saved(TRAINEES);
  if (trainee?.exists()) return { kind: 'trainee', trainee: traineeFrom(trainee) };
  return null;
}
