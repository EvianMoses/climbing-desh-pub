import { useEffect, useMemo, useRef, useState } from 'react';
import type { TraineeRecord, WorkoutRecord } from '../data/records.ts';
import { confirmWorkout } from '../data/workouts.ts';
import { allowedPerformedRange, isDayInRange, type DayKey } from '../domain/dates.ts';
import { normalizeNote, workoutLines, type LineDraft } from '../domain/feedback.ts';
import { NOTE_MAX_LENGTH } from '../domain/types.ts';
import { db } from '../firebase.ts';
import { dayChoices, formatDay } from '../ui/format.ts';
import { Icon } from '../ui/icons.tsx';
import { Sheet } from '../ui/Sheet.tsx';

interface Props {
  trainee: TraineeRecord;
  workout: WorkoutRecord;
  onClose: () => void;
  /** The confirmation is saved on the device; the promise settles when the server has it. */
  onSent: (saved: Promise<void>) => void;
}

/** What the trainee checked, in a sentence. */
function summary(lines: LineDraft[]): string {
  const done = lines.filter((line) => line.done).length;
  const notes = lines.filter((line) => normalizeNote(line.note)).length;
  const checks =
    done === lines.length
      ? 'סימנת את כל החלקים'
      : done === 0
        ? 'לא סימנת אף חלק כבוצע'
        : `סימנת ${done} מתוך ${lines.length} חלקים`;
  return `${checks}${notes === 0 ? '' : notes === 1 ? ', עם הערה אחת' : `, עם ${notes} הערות`}.`;
}

/**
 * One page (docs/SCREENS.md, T2; ADR-028): each line of the workout to check, with a note if the trainee
 * wants one, then the overall difficulty, the day and the final confirmation.
 */
export function ConfirmSheet({ trainee, workout, onClose, onSent }: Props) {
  const [range] = useState(() => allowedPerformedRange(trainee, workout, new Date()));
  const parts = useMemo(() => workoutLines(workout.text), [workout.text]);
  // Nothing starts as done: every check is the trainee's own choice.
  const [lines, setLines] = useState<LineDraft[]>(() => parts.map(() => ({ done: false, note: '' })));
  const [writing, setWriting] = useState<number[]>([]);
  const [difficulty, setDifficulty] = useState<number | null>(null);
  const [day, setDay] = useState<DayKey>(range.max);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState('');

  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);

  const { days, more } = dayChoices(range);
  const complete = difficulty !== null && isDayInRange(day, range);
  const change = (i: number, line: Partial<LineDraft>) =>
    setLines((all) => all.map((old, j) => (j === i ? { ...old, ...line } : old)));

  const send = () => {
    try {
      onSent(confirmWorkout(db, trainee, workout, { lines, difficulty, performedDay: day }));
    } catch (e) {
      console.error(e);
      setError('האישור לא נשמר. ייתכן שהאימון השתנה בינתיים. סגרו את החלון ונסו שוב.');
    }
  };

  return (
    <Sheet label="אישור אימון" onClose={onClose}>
      <div className="sheet-head">
        <h2 ref={title} tabIndex={-1}>
          איך היה האימון?
        </h2>
        <button type="button" className="text-button" onClick={onClose}>
          ביטול
        </button>
      </div>
      <p className="muted">מסמנים כל חלק שעשית. אפשר לכתוב הערה על כל חלק, והמאמנים יקראו אותה.</p>

      <ul className="parts">
        {parts.map((text, i) => (
          <li key={i} className="part">
            <button
              type="button"
              className="part-check"
              aria-pressed={lines[i]?.done ?? false}
              onClick={() => change(i, { done: !lines[i].done })}
            >
              <span className="box">{lines[i]?.done && <Icon name="check" />}</span>
              <span className="part-text">{text}</span>
            </button>
            {writing.includes(i) ? (
              <div className="field part-note">
                <textarea
                  rows={2}
                  maxLength={NOTE_MAX_LENGTH}
                  aria-label={`הערה על ${text}`}
                  placeholder="מה כדאי שהמאמנים יידעו?"
                  autoFocus
                  value={lines[i].note}
                  onChange={(e) => change(i, { note: e.target.value })}
                />
                <span className="muted">
                  {lines[i].note.length} מתוך {NOTE_MAX_LENGTH} תווים
                </span>
              </div>
            ) : (
              <button type="button" className="text-button add-note" onClick={() => setWriting([...writing, i])}>
                + הוספת הערה
              </button>
            )}
          </li>
        ))}
      </ul>

      <div className="field">
        <h3>כמה קשה היה בסך הכול?</h3>
        <div className="levels">
          {[1, 2, 3, 4, 5].map((d) => (
            <button
              key={d}
              type="button"
              className="option"
              aria-pressed={difficulty === d}
              onClick={() => setDifficulty(d)}
            >
              {d}
            </button>
          ))}
        </div>
        <div className="level-ends muted">
          <span>קל מאוד</span>
          <span>קשה מאוד</span>
        </div>
      </div>

      <div className="days">
        <h3>מתי עשית את האימון?</h3>
        {days.map((d) => (
          <button
            key={d.day}
            type="button"
            className="option"
            aria-pressed={!picking && day === d.day}
            onClick={() => {
              setPicking(false);
              setDay(d.day);
            }}
          >
            {d.label}
          </button>
        ))}
        {more && (
          <button type="button" className="option" aria-pressed={picking} onClick={() => setPicking(true)}>
            ביום אחר
          </button>
        )}
        {picking && (
          <div className="field">
            <label htmlFor="day">תאריך האימון</label>
            <input
              id="day"
              type="date"
              min={range.min}
              max={range.max}
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </div>
        )}
        {range.min !== range.max && (
          <p className="muted">אפשר לבחור מ{formatDay(range.min, range.max)} ועד היום.</p>
        )}
      </div>

      <div className="summary">
        <p>{summary(lines)}</p>
        <p className="muted">
          {difficulty === null ? 'כדי לאשר, בוחרים כמה קשה היה.' : 'אחרי האישור אי אפשר לשנות.'}
        </p>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <button type="button" className="button" disabled={!complete} onClick={send}>
        אישור סופי
      </button>
    </Sheet>
  );
}
