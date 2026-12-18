// The numbers on the statistics page (docs/SCREENS.md, C6). Computed on the device from the workouts
// performed in the last weeks. Workouts entered after the fact (ADR-017) count as performed, but
// have no feedback, so they are not part of any average.

import { addDays, daysBetween, israelDayKey, type DayKey } from './dates.ts';
import { DIFFICULTY_MAX } from './types.ts';

export const STATS_WEEKS = 12;
export const RECENT_DAYS = 30;

export interface PerformedWorkout {
  traineeEmail: string;
  performedOn: Date | null;
  feedback: { percent: number; difficulty: number } | null;
}

export interface Averages {
  /** Null when there is no feedback to average. */
  percent: number | null;
  difficulty: number | null;
}

function mean(values: number[]): number | null {
  return values.length === 0 ? null : values.reduce((sum, v) => sum + v, 0) / values.length;
}

export function averages(workouts: PerformedWorkout[]): Averages {
  const feedback = workouts.flatMap((w) => (w.feedback ? [w.feedback] : []));
  return { percent: mean(feedback.map((f) => f.percent)), difficulty: mean(feedback.map((f) => f.difficulty)) };
}

/** The Sunday that starts this day's week. */
export function weekStart(day: DayKey): DayKey {
  return addDays(day, -new Date(`${day}T00:00:00Z`).getUTCDay());
}

/** The first day the page needs: the start of the earliest week shown. */
export function statsSince(today: DayKey): DayKey {
  return addDays(weekStart(today), -7 * (STATS_WEEKS - 1));
}

export interface WeekStats extends Averages {
  start: DayKey;
  end: DayKey;
  count: number;
}

const dayOf = (w: PerformedWorkout) => (w.performedOn ? israelDayKey(w.performedOn) : null);

/** The last weeks, oldest first, with empty weeks included. The last one is the current week. */
export function weeklyStats(workouts: PerformedWorkout[], today: DayKey): WeekStats[] {
  const dated = workouts.map((w) => ({ ...w, day: dayOf(w) ?? '' }));
  return Array.from({ length: STATS_WEEKS }, (_, i) => {
    const start = addDays(statsSince(today), 7 * i);
    const end = addDays(start, 6);
    const inWeek = dated.filter((w) => w.day >= start && w.day <= end);
    return { start, end, count: inWeek.length, ...averages(inWeek) };
  });
}

/** How many workouts were rated 1, 2 and so on. */
export function difficultyCounts(workouts: PerformedWorkout[]): number[] {
  return Array.from(
    { length: DIFFICULTY_MAX },
    (_, i) => workouts.filter((w) => w.feedback?.difficulty === i + 1).length,
  );
}

export interface TraineeStats extends Averages {
  recent: number;
  /** Days since the last performed workout; null if there was none. */
  sinceLast: number | null;
}

/** One trainee's row. The averages cover the weeks the page shows. */
export function traineeStats(
  trainee: { email: string; lastPerformedOn: Date | null },
  workouts: PerformedWorkout[],
  today: DayKey,
): TraineeStats {
  const own = workouts.filter((w) => w.traineeEmail === trainee.email);
  const firstRecent = addDays(today, 1 - RECENT_DAYS);
  return {
    recent: own.filter((w) => (dayOf(w) ?? '') >= firstRecent).length,
    ...averages(own),
    sinceLast: trainee.lastPerformedOn ? daysBetween(israelDayKey(trainee.lastPerformedOn), today) : null,
  };
}
