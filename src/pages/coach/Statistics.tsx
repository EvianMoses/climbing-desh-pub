import { useEffect, useState, type ReactNode } from 'react';
import type { TraineeRecord, WorkoutRecord } from '../../data/records.ts';
import { listPerformedSince } from '../../data/workouts.ts';
import { israelDayKey, type DayKey } from '../../domain/dates.ts';
import {
  RECENT_DAYS,
  STATS_WEEKS,
  averages,
  difficultyCounts,
  statsSince,
  traineeStats,
  weeklyStats,
  type TraineeStats,
  type WeekStats,
} from '../../domain/stats.ts';
import { db } from '../../firebase.ts';
import { shortDay } from '../../ui/format.ts';
import { Header } from '../../ui/Header.tsx';
import { go } from '../../ui/route.ts';
import { WeekChart } from '../../ui/WeekChart.tsx';
import { CoachMenu } from './CoachMenu.tsx';
import { LATE_DAYS, useCoach, useOpenDays } from './context.ts';

const NONE = '—';
const percentText = (value: number | null) => (value === null ? NONE : `${Math.round(value)}%`);
const difficultyText = (value: number | null) => (value === null ? NONE : value.toFixed(1));

/** Clean steps for a count, with the top at or above the largest one. */
function countTicks(largest: number): number[] {
  const step = [1, 2, 5, 10, 20, 50, 100].find((s) => s * 4 >= largest) ?? Math.ceil(largest / 4);
  const steps = Math.max(2, Math.ceil(largest / step));
  return Array.from({ length: steps + 1 }, (_, i) => i * step);
}

function Panel({ title, value, about, children }: { title: string; value?: string; about: string; children: ReactNode }) {
  return (
    <section className="card glass clear stats">
      <div>
        <div className="row spread">
          <h2>{title}</h2>
          {value !== undefined && <strong className="figure">{value}</strong>}
        </div>
        <p className="muted">{about}</p>
      </div>
      {children}
    </section>
  );
}

/** The three weekly charts. Choosing a week in one shows it in all of them. */
function Weeks({ weeks, workouts, today }: { weeks: WeekStats[]; workouts: WorkoutRecord[]; today: DayKey }) {
  const [picked, setPicked] = useState<number | null>(null);
  const date = (day: DayKey) => shortDay(day, today).date;
  const week = picked === null ? null : weeks[picked];
  const all = averages(workouts);
  const about = week ? `בשבוע ${date(week.start)} עד ${date(week.end)}` : `ב-${STATS_WEEKS} השבועות האחרונים`;
  const shared = { labels: weeks.map((w) => date(w.start)), picked, onPick: setPicked };
  return (
    <>
      <Panel title="אימונים שבוצעו" value={String(week ? week.count : workouts.length)} about={about}>
        <WeekChart
          {...shared}
          kind="columns"
          values={weeks.map((w) => w.count)}
          ticks={countTicks(Math.max(...weeks.map((w) => w.count)))}
        />
      </Panel>
      <Panel title="אחוז ביצוע ממוצע" value={percentText((week ?? all).percent)} about={about}>
        <WeekChart
          {...shared}
          kind="line"
          values={weeks.map((w) => w.percent)}
          ticks={[0, 25, 50, 75, 100]}
          formatTick={(t) => `${t}%`}
        />
      </Panel>
      <Panel title="קושי ממוצע" value={difficultyText((week ?? all).difficulty)} about={about}>
        <WeekChart {...shared} kind="line" values={weeks.map((w) => w.difficulty)} ticks={[1, 2, 3, 4, 5]} />
      </Panel>
      <details className="card glass">
        <summary>המספרים לפי שבוע</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">שבוע</th>
              <th scope="col">אימונים</th>
              <th scope="col">ביצוע</th>
              <th scope="col">קושי</th>
            </tr>
          </thead>
          <tbody>
            {[...weeks].reverse().map((w) => (
              <tr key={w.start}>
                <th scope="row">{date(w.start)}</th>
                <td>{w.count}</td>
                <td>{percentText(w.percent)}</td>
                <td>{difficultyText(w.difficulty)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

function Difficulties({ workouts }: { workouts: WorkoutRecord[] }) {
  const counts = difficultyCounts(workouts);
  const largest = Math.max(...counts, 1);
  return (
    <Panel title="התפלגות הקושי" about="כמה אימונים קיבלו כל דירוג, מ-1 (קל מאוד) עד 5 (קשה מאוד)">
      <ul className="bars">
        {counts.map((count, i) => (
          <li key={i} aria-label={`קושי ${i + 1}: ${count} אימונים`}>
            <span>{i + 1}</span>
            <span className="bar-room">
              <span className="bar" style={{ width: `${(count / largest) * 100}%` }} />
            </span>
            <strong>{count}</strong>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

interface Row extends TraineeStats {
  trainee: TraineeRecord;
  open: number | null;
}

type Column = 'name' | 'recent' | 'percent' | 'difficulty' | 'sinceLast' | 'open';

const COLUMNS: { key: Column; label: string }[] = [
  { key: 'name', label: 'שם' },
  { key: 'recent', label: `ב-${RECENT_DAYS} יום` },
  { key: 'percent', label: 'ביצוע' },
  { key: 'difficulty', label: 'קושי' },
  { key: 'sinceLast', label: 'ימים מאז' },
  { key: 'open', label: 'ימים פתוח' },
];

/** Largest first; someone with no value goes last. Names go by the alphabet. */
function compare(column: Column) {
  return (a: Row, b: Row) => {
    const names = a.trainee.name.localeCompare(b.trainee.name, 'he');
    return column === 'name' ? names : (b[column] ?? -1) - (a[column] ?? -1) || names;
  };
}

function Trainees({ workouts, today }: { workouts: WorkoutRecord[]; today: DayKey }) {
  const { trainees } = useCoach();
  const openDays = useOpenDays();
  // Who has not trained for the longest comes first: the question this table answers.
  const [sort, setSort] = useState<Column>('sinceLast');
  const rows: Row[] = trainees
    .filter((t) => t.active)
    .map((trainee) => ({ trainee, open: openDays(trainee), ...traineeStats(trainee, workouts, today) }))
    .sort(compare(sort));
  return (
    <Panel
      title="לפי מתאמן"
      about={`״ימים מאז״: מהאימון האחרון. ״ימים פתוח״: כמה זמן האימון הנוכחי מחכה. הממוצעים הם מ-${STATS_WEEKS} השבועות האחרונים. לחיצה על כותרת ממיינת.`}
    >
      <table>
        <thead>
          <tr>
            {COLUMNS.map(({ key, label }) => (
              <th key={key} scope="col" aria-sort={sort === key ? (key === 'name' ? 'ascending' : 'descending') : undefined}>
                <button type="button" onClick={() => setSort(key)}>
                  {label}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.trainee.email}>
              <th scope="row">
                <button type="button" onClick={() => go({ page: 'trainee', email: r.trainee.email })}>
                  {r.trainee.name}
                </button>
              </th>
              <td>{r.recent}</td>
              <td>{percentText(r.percent)}</td>
              <td>{difficultyText(r.difficulty)}</td>
              <td>{r.sinceLast ?? NONE}</td>
              <td className={r.open !== null && r.open >= LATE_DAYS ? 'error' : undefined}>{r.open ?? NONE}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

/** How the group is doing (docs/SCREENS.md, C6). */
export function Statistics() {
  const [today] = useState(() => israelDayKey(new Date()));
  const [workouts, setWorkouts] = useState<WorkoutRecord[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setFailed(false);
    listPerformedSince(db, statsSince(today)).then(
      (all) => current && setWorkouts(all),
      (error: unknown) => {
        console.error(error);
        if (current) setFailed(true);
      },
    );
    return () => {
      current = false;
    };
  }, [today, attempt]);

  return (
    <main className="page tabbed">
      <Header start={<CoachMenu />} title="סטטיסטיקות" />
      {failed && (
        <section className="card glass clear" role="alert">
          <p>הסטטיסטיקות צריכות קליטה, ולא הצלחנו לטעון אותן.</p>
          <button type="button" className="button" onClick={() => setAttempt(attempt + 1)}>
            ניסיון נוסף
          </button>
        </section>
      )}
      {!failed && !workouts && (
        <p role="status" className="loading">
          טוען…
        </p>
      )}
      {workouts?.length === 0 && (
        <section className="card glass clear">
          <p>עוד אין אימונים ב-{STATS_WEEKS} השבועות האחרונים. הגרפים יופיעו אחרי האימון הראשון שיאושר.</p>
        </section>
      )}
      {workouts && workouts.length > 0 && (
        <>
          <Weeks weeks={weeklyStats(workouts, today)} workouts={workouts} today={today} />
          <Difficulties workouts={workouts} />
        </>
      )}
      {workouts && <Trainees workouts={workouts} today={today} />}
    </main>
  );
}
