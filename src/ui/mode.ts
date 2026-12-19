// A coach can be someone else's trainee. They see the coaches' side, and switch to their own
// trainee page from the menu (ADR-027). Kept on the device, so the app opens where they left it.

import { useState } from 'react';

const KEY = 'trainee-mode';

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === 'on';
  } catch {
    return false; // storage is blocked: switching still works until the page closes
  }
}

/** Also on signing out, so the next person on this device starts in the right place. */
export function saveTraineeMode(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, 'on');
    else localStorage.removeItem(KEY);
  } catch {
    // See read.
  }
}

export function useTraineeMode(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(read);
  return [
    on,
    (next) => {
      saveTraineeMode(next);
      setOn(next);
    },
  ];
}
