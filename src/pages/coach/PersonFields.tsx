import { useId } from 'react';
import { DataError } from '../../data/errors.ts';

/** What to tell the coach when adding a person, or entering a past workout, did not work. */
export function explainSave(error: unknown, taken: string): string {
  if (error instanceof DataError) {
    if (error.code === 'already-exists') return taken;
    if (error.code === 'invalid-input') return 'משהו בפרטים לא תקין. כדאי לבדוק את הכתובת.';
  }
  console.error(error);
  return 'לא נשמר. בדקו שיש קליטה ונסו שוב.';
}

interface Props {
  name: string;
  email: string;
  /** The email is the person's identity here: it cannot change once they are added. */
  fixedEmail?: boolean;
  busy: boolean;
  error: string;
  action: string;
  onName: (name: string) => void;
  onEmail: (email: string) => void;
  onSubmit: () => void;
}

/** Name and Gmail address, for trainees (C4) and coaches (C7). */
export function PersonFields(p: Props) {
  const id = useId();
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        p.onSubmit();
      }}
    >
      <div className="field">
        <label htmlFor={`${id}-name`}>שם</label>
        <input
          id={`${id}-name`}
          required
          maxLength={80}
          autoComplete="off"
          value={p.name}
          onChange={(e) => p.onName(e.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor={`${id}-email`}>כתובת Gmail</label>
        <input
          id={`${id}-email`}
          type="email"
          dir="ltr"
          required
          disabled={p.fixedEmail}
          autoComplete="off"
          autoCapitalize="none"
          value={p.email}
          onChange={(e) => p.onEmail(e.target.value)}
        />
        <span className="muted">
          {p.fixedEmail
            ? 'את הכתובת אי אפשר לשנות.'
            : 'חייבת להיות הכתובת של חשבון הגוגל שנכנסים איתו, בדיוק כמו שהיא כתובה שם.'}
        </span>
      </div>
      {p.error && (
        <p className="error" role="alert">
          {p.error}
        </p>
      )}
      <button type="submit" className="button" disabled={p.busy || p.name.trim() === '' || p.email.trim() === ''}>
        {p.busy ? 'שומר…' : p.action}
      </button>
    </form>
  );
}
