import { useState } from 'react';
import { usingEmulators } from '../firebase.ts';
import { signIn, signInAsDemo } from '../session.ts';
import { ThemePicker } from '../ui/Menu.tsx';

const DEMO = [
  ['בר', 'bar@example.com'],
  ['גל', 'gal@example.com'],
  ['דנה', 'dana@example.com'],
  ['ורד (ארכיון)', 'vered@example.com'],
  ['יובל (חדש)', 'yuval@example.com'],
  ['מאיה (מנהלת)', 'maya@example.com'],
  ['יעל (מאמנת)', 'yael@example.com'],
  ['לא רשום', 'nobody@example.com'],
];

// The person closed Google's window, or tapped twice: not an error to report.
const SILENT = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'];

function explain(code: string): string {
  if (code === 'auth/popup-blocked') {
    return 'הדפדפן חסם את חלון הכניסה. צריך לאשר חלונות קופצים ולנסות שוב.';
  }
  if (code === 'auth/network-request-failed') return 'אין חיבור לאינטרנט. נסו שוב כשתהיה קליטה.';
  return 'הכניסה לא הצליחה. אם פתחתם את הקישור מתוך אפליקציה אחרת, פתחו אותו בדפדפן ונסו שוב.';
}

/** docs/SCREENS.md, P1. */
export function SignIn() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const attempt = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      const code = (e as { code?: string }).code ?? '';
      if (!SILENT.includes(code)) {
        console.error(e);
        setError(explain(code));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page center">
      <section className="card glass clear">
        <h1>אימוני טיפוס</h1>
        <p>האימונים שלך, במקום אחד.</p>
        <button type="button" className="button" disabled={busy} onClick={() => void attempt(signIn)}>
          כניסה עם Google
        </button>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </section>
      <section className="card glass">
        <ThemePicker />
      </section>
      {usingEmulators && (
        <section className="card glass">
          <p className="muted">סביבת פיתוח: כניסה לדוגמה</p>
          <div className="demo-accounts">
            {DEMO.map(([name, email]) => (
              <button
                key={email}
                type="button"
                className="option"
                disabled={busy}
                onClick={() => void attempt(() => signInAsDemo(email))}
              >
                {name}
              </button>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
