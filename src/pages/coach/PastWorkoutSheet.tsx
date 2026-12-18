import { useState } from 'react';
import type { TraineeRecord } from '../../data/records.ts';
import { enterPastWorkout } from '../../data/workouts.ts';
import { isDayKey, israelDayKey } from '../../domain/dates.ts';
import { db } from '../../firebase.ts';
import { Sheet } from '../../ui/Sheet.tsx';
import { useCoach } from './context.ts';
import { explainSave } from './PersonFields.tsx';
import { WorkoutText, type Draft } from './WorkoutText.tsx';

/** A workout the trainee already did, which nobody wrote ahead (docs/SCREENS.md, C9; ADR-017). */
export function PastWorkoutSheet({ trainee, onClose }: { trainee: TraineeRecord; onClose: () => void }) {
  const { author } = useCoach();
  const [today] = useState(() => israelDayKey(new Date()));
  const [draft, setDraft] = useState<Draft>({ text: '' });
  const [day, setDay] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await enterPastWorkout(db, author, trainee.email, { ...draft, performedDay: day });
      onClose();
    } catch (e) {
      setError(explainSave(e, ''));
      setBusy(false);
    }
  };

  return (
    <Sheet label="אימון שכבר בוצע" onClose={onClose}>
      <div className="sheet-head">
        <h2>אימון שכבר בוצע</h2>
        <button type="button" className="text-button" onClick={onClose}>
          ביטול
        </button>
      </div>
      <p className="muted">האימון ייכנס להיסטוריה של {trainee.name} בלי פידבק. אימון פתוח, אם יש, לא משתנה.</p>
      <div className="field">
        <label htmlFor="past-day">מתי בוצע</label>
        <input id="past-day" type="date" max={today} value={day} onChange={(e) => setDay(e.target.value)} />
      </div>
      <WorkoutText label="האימון" draft={draft} onChange={setDraft} />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className="button"
        disabled={busy || draft.text.trim() === '' || !isDayKey(day) || day > today}
        onClick={() => void save()}
      >
        {busy ? 'שומר…' : 'הוספה להיסטוריה'}
      </button>
    </Sheet>
  );
}
