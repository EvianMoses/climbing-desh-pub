import { useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { clearIndexedDbPersistence, terminate, waitForPendingWrites } from 'firebase/firestore';
import { rememberedRole, resolveRole, type Role } from './data/roles.ts';
import { auth, db, usingEmulators } from './firebase.ts';
import { clearDrafts } from './ui/drafts.ts';
import { saveTraineeMode } from './ui/mode.ts';

export type Session =
  | { state: 'loading' }
  | { state: 'signed-out' }
  | { state: 'failed'; retry: () => void }
  | { state: 'ready'; role: Role };

let leaving = false; // this tab is signing out, and will reload by itself

/** Who is signed in, and whether they are a coach, a trainee or neither. */
export function useSession(): Session {
  const [session, setSession] = useState<Session>({ state: 'loading' });

  useEffect(() => {
    let turn = 0; // only the latest lookup may answer
    let signedIn = false;
    const load = async (email: string | null) => {
      const mine = ++turn;
      if (!email) {
        // Signed out in another tab, which also deleted the saved data: this tab has to start over.
        if (signedIn && !leaving) location.reload();
        setSession({ state: 'signed-out' });
        return;
      }
      signedIn = true;
      setSession({ state: 'loading' });
      const remembered = await rememberedRole(db, email);
      if (mine !== turn) return;
      if (remembered) setSession({ state: 'ready', role: remembered });
      try {
        const role = await resolveRole(db, email);
        // The pages follow their own data live: only a change of role matters here.
        if (mine === turn && JSON.stringify(role) !== JSON.stringify(remembered)) {
          setSession({ state: 'ready', role });
        }
      } catch (error) {
        console.error(error);
        if (mine === turn && !remembered) setSession({ state: 'failed', retry: () => void load(email) });
      }
    };
    const stop = onAuthStateChanged(auth, (user) => void load(user?.email ?? null));
    return () => {
      turn++;
      stop();
    };
  }, []);

  return session;
}

export async function signIn(): Promise<void> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  await signInWithPopup(auth, provider);
}

/** Development only: sign in to the Auth emulator as one of the demo people. */
export async function signInAsDemo(email: string): Promise<void> {
  if (!usingEmulators) throw new Error('Only with the emulators');
  const token = JSON.stringify({ sub: email, email, email_verified: true });
  await signInWithCredential(auth, GoogleAuthProvider.credential(token));
}

/**
 * Signs out and deletes the data cached on this device. Returns false, and does nothing, when
 * something has not reached the server yet: signing out would lose it.
 */
export async function leave(): Promise<boolean> {
  const sent = await Promise.race([
    waitForPendingWrites(db).then(() => true),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 3000)),
  ]);
  if (!sent) return false;
  leaving = true;
  clearDrafts();
  saveTraineeMode(false);
  history.replaceState(null, '');
  await signOut(auth);
  await terminate(db);
  await clearIndexedDbPersistence(db).catch(console.error); // reloading matters more
  location.reload();
  return true;
}
