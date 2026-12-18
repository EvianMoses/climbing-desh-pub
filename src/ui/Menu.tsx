import { createContext, useContext, useState, type ReactNode } from 'react';
import { auth } from '../firebase.ts';
import { leave } from '../session.ts';
import { Icon } from './icons.tsx';
import { Drawer } from './Sheet.tsx';
import type { ThemeChoice } from './theme.ts';

export const ThemeContext = createContext<[ThemeChoice, (choice: ThemeChoice) => void]>(['system', () => {}]);

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: 'system', label: 'לפי הטלפון' },
  { value: 'light', label: 'בהיר' },
  { value: 'dark', label: 'כהה' },
];

export function ThemePicker() {
  const [choice, choose] = useContext(ThemeContext);
  return (
    <fieldset className="themes">
      <legend>מראה</legend>
      {THEMES.map(({ value, label }) => (
        <label key={value} className="option">
          <input type="radio" name="theme" checked={choice === value} onChange={() => choose(value)} />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

interface Props {
  /** Whose account this is. */
  name: string;
  /** More rows for the menu. */
  children?: ReactNode;
}

/** The menu button and the side menu: who is signed in, appearance, and signing out. */
export function Menu({ name, children }: Props) {
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState<'no' | 'trying' | 'blocked'>('no');

  const signOut = async () => {
    setLeaving('trying');
    try {
      if (!(await leave())) setLeaving('blocked');
    } catch (error) {
      console.error(error);
      setLeaving('blocked');
    }
  };

  return (
    <>
      <button
        type="button"
        className="icon-button"
        aria-label="תפריט"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Icon name="menu" />
      </button>
      {open && (
        <Drawer label="תפריט" onClose={() => setOpen(false)}>
          {(close) => (
            <>
              <div className="drawer-head">
                <div className="title">
                  <strong>{name}</strong>
                  <p className="muted one-line address" dir="ltr">
                    {auth.currentUser?.email}
                  </p>
                </div>
                <button type="button" className="icon-button" aria-label="סגירה" onClick={close}>
                  <Icon name="close" />
                </button>
              </div>
              {children}
              <ThemePicker />
              <div className="drawer-end">
                {leaving === 'blocked' && (
                  <p className="error" role="alert">
                    יש שינוי שעוד לא נשלח. צריך קליטה כדי להתנתק בלי לאבד אותו.
                  </p>
                )}
                <button
                  type="button"
                  className="menu-row"
                  disabled={leaving === 'trying'}
                  onClick={() => void signOut()}
                >
                  <Icon name="leave" />
                  {leaving === 'trying' ? 'מתנתק…' : 'התנתקות'}
                </button>
              </div>
            </>
          )}
        </Drawer>
      )}
    </>
  );
}
