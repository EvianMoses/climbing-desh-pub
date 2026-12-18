import { useState } from 'react';
import { addCoach, removeCoach } from '../../data/coaches.ts';
import type { CoachRecord } from '../../data/records.ts';
import { watchCoaches } from '../../data/watch.ts';
import { db } from '../../firebase.ts';
import { ConfirmButton } from '../../ui/ConfirmButton.tsx';
import { Header } from '../../ui/Header.tsx';
import { Icon } from '../../ui/icons.tsx';
import { goBack } from '../../ui/route.ts';
import { Sheet } from '../../ui/Sheet.tsx';
import { useCoach, useLive } from './context.ts';
import { PersonFields, explainSave } from './PersonFields.tsx';

function AddCoach({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await addCoach(db, { name, email });
      onClose();
    } catch (e) {
      setError(explainSave(e, 'הכתובת הזו כבר רשומה כמאמן.'));
      setBusy(false);
    }
  };
  return (
    <Sheet label="מאמן חדש" onClose={onClose}>
      <div className="sheet-head">
        <h2>מאמן חדש</h2>
        <button type="button" className="text-button" onClick={onClose}>
          ביטול
        </button>
      </div>
      <p className="muted">הגישה נפתחת מיד: לכל המתאמנים, האימונים, התבניות והערות המאמנים.</p>
      <PersonFields
        name={name}
        email={email}
        busy={busy}
        error={error}
        action="הוספה"
        onName={setName}
        onEmail={setEmail}
        onSubmit={() => void save()}
      />
    </Sheet>
  );
}

const label = (c: CoachRecord) => (c.protected ? 'ניהול, קבוע' : c.manager ? 'ניהול' : '');

/** Who the coaches are. Managers only (docs/SCREENS.md, C7; ADR-014). */
export function Coaches() {
  const { coach: me, follow } = useCoach();
  const [adding, setAdding] = useState(false);
  const coaches = useLive<CoachRecord[]>((next, onError) => watchCoaches(db, next, onError), 'coaches');
  return (
    <main className="page">
      <Header
        title="מאמנים"
        start={
          <button type="button" className="icon-button" aria-label="חזרה" onClick={goBack}>
            <Icon name="back" />
          </button>
        }
      >
        {me.manager && (
          <button type="button" className="button small outline" onClick={() => setAdding(true)}>
            + מאמן חדש
          </button>
        )}
      </Header>
      {coaches?.map((c) => (
        <section key={c.email} className="card glass clear">
          <div>
            <div className="row spread">
              <strong className="name">{c.name}</strong>
              <span className="muted">{label(c)}</span>
            </div>
            <p dir="ltr" className="muted note address">
              {c.email}
            </p>
          </div>
          {me.manager && !c.protected && c.email !== me.email && (
            <ConfirmButton
              label="הסרה"
              className="button small quiet"
              question={`להסיר את ${c.name}? הגישה נסגרת מיד. האימונים שנכתבו נשארים.`}
              action="הסרה"
              onConfirm={() => follow(removeCoach(db, c.email), `ההסרה של ${c.name} לא הצליחה.`)}
            />
          )}
        </section>
      ))}
      {adding && <AddCoach onClose={() => setAdding(false)} />}
    </main>
  );
}
