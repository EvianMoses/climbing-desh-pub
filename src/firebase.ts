// The app's connection to Firebase. In development it talks only to the local emulators.

import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { firebaseConfig } from './firebaseConfig.ts';

export const usingEmulators = import.meta.env.VITE_USE_EMULATORS === 'true';

const app = initializeApp(
  usingEmulators ? { projectId: 'demo-climbing-desh', apiKey: 'demo', authDomain: 'localhost' } : firebaseConfig,
);

export const auth = getAuth(app);
auth.languageCode = 'he';

// The cache keeps workouts readable, and queues confirmations, when reception at the wall is bad.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

if (usingEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}
