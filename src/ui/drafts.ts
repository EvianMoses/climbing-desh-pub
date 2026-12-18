// What a coach is writing, kept on the device until the server has it. A closed tab, a phone call
// or a save that the server refused does not lose the text.

const PREFIX = 'draft:';

/** A trainee's new workout is kept under their email, and a change to their open one under this. */
export const editDraft = (email: string) => `${email}/edit`;

export function readDraft(name: string): string {
  try {
    return localStorage.getItem(PREFIX + name) ?? '';
  } catch {
    return ''; // storage is blocked: writing still works, only without this safety net
  }
}

export function saveDraft(name: string, text: string) {
  try {
    if (text.trim() === '') localStorage.removeItem(PREFIX + name);
    else localStorage.setItem(PREFIX + name, text);
  } catch {
    // See readDraft.
  }
}

/** On signing out, so the next person on this device finds nothing. */
export function clearDrafts() {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key);
  } catch {
    // See readDraft.
  }
}
