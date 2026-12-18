import { useState } from 'react';
import type { TraineeRecord } from '../../data/records.ts';
import { watchTimeline, type LiveTimeline } from '../../data/watch.ts';
import { workoutQueue } from '../../domain/coach.ts';
import { israelDayKey } from '../../domain/dates.ts';
import { db } from '../../firebase.ts';
import { formatDay, openFor } from '../../ui/format.ts';
import { Header } from '../../ui/Header.tsx';
import { Ring } from '../../ui/Ring.tsx';
import { go } from '../../ui/route.ts';
import { CoachMenu } from './CoachMenu.tsx';
import { LATE_DAYS, useCoach, useLive, useOpenDays } from './context.ts';
import { TraineeSheet } from './TraineeSheet.tsx';

/** A trainee who needs a workout, with how the last one went. */
function WaitingRow({ trainee }: { trainee: TraineeRecord }) {
  const timeline = useLive<LiveTimeline>(
    (next, onError) => watchTimeline(db, trainee.email, 1, next, onError),
    trainee.email,
  );
  const last = timeline?.done[0];
  const today = israelDayKey(new Date());
  return (
    <button type="button" className="list-row" onClick={() => go({ page: 'trainee', email: trainee.email })}>
      <Ring percent={last?.feedback?.percent ?? null} label={trainee.lastPerformedOn ? '' : 'חדש'} />
      <span className="list-main">
        <strong>{trainee.name}</strong>
        <span className="muted">
          {trainee.lastPerformedOn ? formatDay(israelDayKey(trainee.lastPerformedOn), today) : 'עוד אין אימונים'}
        </span>
      </span>
      {last?.feedback && <span className="muted">קושי {last.feedback.difficulty}</span>}
    </button>
  );
}

/** The coach's home: who needs a workout first, then who has one open (docs/SCREENS.md, C1). */
export function TraineeList() {
  const { trainees } = useCoach();
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const [showArchive, setShowArchive] = useState(false);
  const openDays = useOpenDays();

  const found = trainees.filter((t) => t.name.includes(search.trim()));
  const waiting = workoutQueue(found);
  const open = found
    .filter((t) => t.active && t.openWorkoutId !== null)
    .map((trainee) => ({ trainee, days: openDays(trainee) }))
    .sort((a, b) => (b.days ?? -1) - (a.days ?? -1)); // the longest wait first
  const archived = found.filter((t) => !t.active);

  return (
    <main className="page tabbed">
      <Header start={<CoachMenu />} title="מתאמנים">
        <button type="button" className="button small outline" onClick={() => setAdding(true)}>
          + מתאמן חדש
        </button>
      </Header>

      <input
        type="search"
        className="search"
        aria-label="חיפוש מתאמן"
        placeholder="חיפוש לפי שם"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {trainees.length === 0 && (
        <section className="card glass clear">
          <p>עוד אין מתאמנים. מוסיפים את הראשון בכפתור ״מתאמן חדש״ למעלה.</p>
        </section>
      )}
      {trainees.length > 0 && found.length === 0 && (
        <section className="card glass clear">
          <p>אין מתאמן בשם הזה.</p>
        </section>
      )}

      {waiting.length > 0 && (
        <section className="panel glass clear">
          <h2>
            <span>צריכים אימון חדש</span>
            <span>{waiting.length}</span>
          </h2>
          {waiting.map((t) => (
            <WaitingRow key={t.email} trainee={t} />
          ))}
          {waiting.length > 1 && (
            <button
              type="button"
              className="button"
              onClick={() => go({ page: 'trainee', email: waiting[0].email })}
            >
              לכתוב לכולם ברצף
            </button>
          )}
        </section>
      )}

      {open.length > 0 && (
        <section className="panel glass">
          <h2>
            <span>יש אימון פתוח</span>
            <span>{open.length}</span>
          </h2>
          {open.map(({ trainee, days }) => (
            <button
              key={trainee.email}
              type="button"
              className="list-row"
              onClick={() => go({ page: 'trainee', email: trainee.email })}
            >
              <strong className="list-main">{trainee.name}</strong>
              {days !== null && <span className={days >= LATE_DAYS ? 'error' : 'muted'}>{openFor(days)}</span>}
            </button>
          ))}
        </section>
      )}

      {archived.length > 0 && (
        <section className="panel glass">
          <button
            type="button"
            className="list-row"
            aria-expanded={showArchive}
            onClick={() => setShowArchive(!showArchive)}
          >
            <span className="list-main">ארכיון ({archived.length})</span>
            <span className="muted">{showArchive ? 'הסתרה' : 'הצגה'}</span>
          </button>
          {showArchive &&
            archived.map((t) => (
              <button
                key={t.email}
                type="button"
                className="list-row"
                onClick={() => go({ page: 'trainee', email: t.email })}
              >
                <strong className="list-main">{t.name}</strong>
              </button>
            ))}
        </section>
      )}

      {adding && <TraineeSheet onClose={() => setAdding(false)} />}
    </main>
  );
}
