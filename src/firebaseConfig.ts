// Your Firebase web app's settings: Firebase console > Project settings > Your apps.
// They are not secret, because every visitor's browser receives them. Access is controlled by
// firestore.rules. Development does not use them: it talks to the local emulators.
export const firebaseConfig = {
  apiKey: 'your-api-key',
  authDomain: 'your-project-id.firebaseapp.com',
  projectId: 'your-project-id',
  storageBucket: 'your-project-id.firebasestorage.app',
  messagingSenderId: '000000000000',
  appId: '1:000000000000:web:0000000000000000000000',
};
