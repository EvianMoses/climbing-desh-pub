import { useRef, useState } from 'react';
import type { WorkoutRecord } from '../data/records.ts';
import type { LiveTimeline } from '../data/watch.ts';
import { israelDayKey, type DayKey } from '../domain/dates.ts';
import { workoutLines } from '../domain/feedback.ts';
import type { LineFeedback } from '../domain/types.ts';
import { shortDay } from './format.ts';
import { Icon } from './icons.tsx';
import { Ring } from './Ring.tsx';
import { useRope } from './useRope.ts';

/** Lines that were done and have no note are hidden after this many, until "show more". */
const SHORT = 3;

/**
 * The workout's lines with what the trainee reported on each (ADR-028). What was not done, and every
 * note, stays in sight in a shortened card: that is what the coaches read it for.
 */
function ReportedLines({ text, lines, full }: { text: string; lines: LineFeedback[]; full: boolean }) {
  return (
    <ul className="reported">
      {workoutLines(text).map((part, i) => {
        const { done = true, note } = lines[i] ?? {};
        if (!full && i >= SHORT && done && !note) return null;
        return (
          <li key={i} className={done ? undefined : 'skipped'}>
            <span className="mark" role="img" aria-label={done ? 'בוצע' : 'לא בוצע'}>
              {done ? <Icon name="check" /> : '–'}
            </span>
            <span className="line-text">
              {part}
              {note && <span className="said">״{note}״</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** How many lines a shortened card leaves out. */
function hiddenLines(text: string, lines: LineFeedback[]): number {
  return workoutLines(text).filter((_, i) => i >= SHORT && (lines[i]?.done ?? true) && !lines[i]?.note).length;
}

/** One performed workout: its day, its ring on the rope, and its card. Long text is shortened. */
function Event({ workout, today }: { workout: WorkoutRecord; today: DayKey }) {
  const [full, setFull] = useState(false);
  const { feedback, text, performedOn, authorName } = workout;
  const lines = feedback?.lines ?? null;
  const long = lines ? hiddenLines(text, lines) > 0 : text.split('\n').length > 3 || text.length > 100;
  const day = performedOn && shortDay(israelDayKey(performedOn), today);
  return (
    <li className="event">
      {day && (
        <p className="event-day">
          <strong>{day.date}</strong>
          <span>{day.weekday}</span>
          {day.year && <span>{day.year}</span>}
        </p>
      )}
      <div className="event-node">{feedback ? <Ring percent={feedback.percent} /> : <span className="dot" />}</div>
      <article className="event-card">
        <div className="event-head muted">
          <span>{feedback ? `קושי ${feedback.difficulty} מתוך 5` : 'הוזן אחרי הביצוע'}</span>
          <span>מאת {authorName}</span>
        </div>
        {lines ? (
          <ReportedLines text={text} lines={lines} full={full} />
        ) : (
          <p className={long && !full ? 'workout-text short' : 'workout-text'}>{text}</p>
        )}
        {long && (
          <button type="button" className="text-button" aria-expanded={full} onClick={() => setFull(!full)}>
            {full ? 'הצג פחות' : 'הצג עוד'}
          </button>
        )}
        {feedback?.note && <p className="note">״{feedback.note}״</p>}
        {workout.unsent && <p className="muted unsent">יישלח כשתחזור הקליטה</p>}
      </article>
    </li>
  );
}

interface Props {
  timeline: LiveTimeline;
  today: DayKey;
  onOlder: () => void;
}

/** Everything the trainee did, oldest first, on a rope that leads down to the next workout. */
export function Timeline({ timeline, today, onOlder }: Props) {
  const ref = useRef<HTMLElement>(null);
  useRope(ref);
  return (
    <section ref={ref} className="timeline" aria-label="אימונים קודמים">
      {timeline.hasOlder && (
        <button type="button" className="button quiet small older" onClick={onOlder}>
          הצג אימונים קודמים
        </button>
      )}
      <div className="rope" aria-hidden="true">
        <div className="rope-fill" />
        <div className="rope-bead" />
      </div>
      <ol>
        {timeline.done.map((w) => (
          <Event key={w.id} workout={w} today={today} />
        ))}
      </ol>
    </section>
  );
}
