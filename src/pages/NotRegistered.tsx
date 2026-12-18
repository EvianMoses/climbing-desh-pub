import { useState } from 'react';
import { leave } from '../session.ts';

/** docs/SCREENS.md, P2. Shows the exact address, so a typo in the coach's list is easy to spot. */
export function NotRegistered({ email }: { email: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
    } catch (error) {
      console.error(error); // the address is on the screen and can be selected by hand
    }
  };

  return (
    <main className="page center">
      <section className="card glass clear">
        <h1>המייל לא רשום</h1>
        <p>הכתובת הזו לא רשומה במערכת. שלחו אותה לאחד המאמנים כדי שיוסיפו אתכם.</p>
        <p dir="ltr" className="note">
          <strong>{email}</strong>
        </p>
        <button type="button" className="button" onClick={() => void copy()}>
          {copied ? 'הכתובת הועתקה' : 'העתקת הכתובת'}
        </button>
        <button type="button" className="button quiet" onClick={() => void leave()}>
          כניסה עם חשבון אחר
        </button>
      </section>
    </main>
  );
}
