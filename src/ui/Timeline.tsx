import { useRef, useState } from 'react';
import type { WorkoutRecord } from '../data/records.ts';
import type { LiveTimeline } from '../data/watch.ts';
import { israelDayKey, type DayKey } from '../domain/dates.ts';
import { shortDay } from './format.ts';
import { Ring } from './Ring.tsx';
import { useRope } from './useRope.ts';

/** One performed workout: its day, its ring on the rope, and its card. Long text is shortened. */
function Event({ workout, today }: { workout: WorkoutRecord; today: DayKey }) {
  const [full, setFull] = useState(false);
  const { feedback, text, performedOn, authorName } = workout;
  const long = text.split('\n').length > 3 || text.length > 100;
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
        <p className={long && !full ? 'workout-text short' : 'workout-text'}>{text}</p>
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
