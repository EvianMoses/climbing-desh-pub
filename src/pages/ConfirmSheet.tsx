import { useEffect, useRef, useState } from 'react';
import type { TraineeRecord, WorkoutRecord } from '../data/records.ts';
import { confirmWorkout } from '../data/workouts.ts';
import { allowedPerformedRange, isDayInRange, type DayKey } from '../domain/dates.ts';
import { NOTE_MAX_LENGTH, PERCENT_OPTIONS } from '../domain/types.ts';
import { db } from '../firebase.ts';
import { dayChoices, formatDay } from '../ui/format.ts';
import { Sheet } from '../ui/Sheet.tsx';

/** A second tap this soon was meant for the step before. */
const SETTLE_MS = 450;

const TITLES = ['כמה מהאימון עשית?', 'כמה קשה היה?', 'מתי עשית את האימון?'];

interface Props {
  trainee: TraineeRecord;
  workout: WorkoutRecord;
  onClose: () => void;
  /** The confirmation is saved on the device; the promise settles when the server has it. */
  onSent: (saved: Promise<void>) => void;
}

/** Percent, then difficulty and a note, then the day and the final confirmation (docs/SCREENS.md, T2). */
export function ConfirmSheet({ trainee, workout, onClose, onSent }: Props) {
  const [range] = useState(() => allowedPerformedRange(trainee, workout, new Date()));
  const [step, setStep] = useState(1);
  const [percent, setPercent] = useState<number | null>(null);
  const [difficulty, setDifficulty] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [day, setDay] = useState<DayKey>(range.max);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState('');

  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), [step]);

  const { days, more } = dayChoices(range);
  const complete = [percent !== null, difficulty !== null, isDayInRange(day, range)][step - 1];

  const turned = useRef(0);
  const turnTo = (to: number) => {
    turned.current = Date.now();
    setStep(to);
  };
  const next = () => {
    // The last step's button stands where "המשך" was, and it is final (ADR-018).
    if (Date.now() - turned.current < SETTLE_MS) return;
    if (step < 3) {
      turnTo(step + 1);
      return;
    }
    try {
      onSent(confirmWorkout(db, trainee, workout, { percent, difficulty, note, performedDay: day }));
    } catch (e) {
      console.error(e);
      setError('האישור לא נשמר. סגרו את החלון ונסו שוב.');
    }
  };

  return (
    <Sheet label="אישור אימון" onClose={onClose}>
      <div className="sheet-head">
        <span className="muted">שלב {step} מתוך 3</span>
        <button type="button" className="text-button" onClick={onClose}>
          ביטול
        </button>
      </div>

      <h2 ref={title} tabIndex={-1}>
        {TITLES[step - 1]}
      </h2>

      {step === 1 && (
        <div className="percents">
          {PERCENT_OPTIONS.map((p) => (
            <button
              key={p}
              type="button"
              className="option"
              aria-pressed={percent === p}
              onClick={() => setPercent(p)}
            >
              {p}%
            </button>
          ))}
        </div>
      )}

      {step === 2 && (
        <>
          <div>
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
          <div className="field">
            <label htmlFor="note">הערה למאמנים (לא חובה)</label>
            <textarea
              id="note"
              rows={3}
              maxLength={NOTE_MAX_LENGTH}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <span className="muted">
              {note.length} מתוך {NOTE_MAX_LENGTH} תווים
            </span>
          </div>
        </>
      )}

      {step === 3 && (
        <>
          <div className="days">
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
            <p>
              עשית {percent}% מהאימון, קושי {difficulty} מתוך 5{note.trim() ? ', עם הערה' : ''}.
            </p>
            <p className="muted">אחרי האישור אי אפשר לשנות.</p>
          </div>
        </>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <div className="sheet-actions">
        <button type="button" className="button" disabled={!complete} onClick={next}>
          {step === 3 ? 'אישור סופי' : 'המשך'}
        </button>
        {step > 1 && (
          <button type="button" className="button quiet" onClick={() => turnTo(step - 1)}>
            חזרה
          </button>
        )}
      </div>
    </Sheet>
  );
}
