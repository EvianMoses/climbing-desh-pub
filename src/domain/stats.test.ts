import { describe, expect, it } from 'vitest';
import { startOfIsraelDay } from './dates.ts';
import {
  averages,
  difficultyCounts,
  statsSince,
  traineeStats,
  weekStart,
  weeklyStats,
  type PerformedWorkout,
} from './stats.ts';

const TODAY = '2026-12-18'; // a Friday

const done = (day: string, percent?: number, difficulty = 3, traineeEmail = 'a@x.com'): PerformedWorkout => ({
  traineeEmail,
  performedOn: startOfIsraelDay(day),
  feedback: percent === undefined ? null : { percent, difficulty },
});

describe('weeks', () => {
  it('start on Sunday', () => {
    expect(weekStart('2026-12-18')).toBe('2026-12-13');
    expect(weekStart('2026-12-13')).toBe('2026-12-13');
    expect(weekStart('2026-12-12')).toBe('2026-12-06');
  });

  it('cover twelve weeks up to the current one, empty ones included', () => {
    const weeks = weeklyStats([], TODAY);
    expect(weeks).toHaveLength(12);
    expect(weeks[0].start).toBe(statsSince(TODAY));
    expect(weeks[0].start).toBe('2026-09-27');
    expect(weeks[11]).toEqual({ start: '2026-12-13', end: '2026-12-19', count: 0, percent: null, difficulty: null });
  });

  it('count every workout, and average only those with feedback', () => {
    const weeks = weeklyStats(
      [done('2026-12-13', 50, 2), done('2026-12-18', 100, 5), done('2026-12-14'), done('2026-12-12', 25, 1)],
      TODAY,
    );
    expect(weeks[11]).toMatchObject({ count: 3, percent: 75, difficulty: 3.5 });
    expect(weeks[10]).toMatchObject({ count: 1, percent: 25, difficulty: 1 });
  });

  it('put a workout in the right week across the autumn clock change', () => {
    // Israel moved to winter time on Sunday 2026-10-25.
    const weeks = weeklyStats([done('2026-10-24', 50), done('2026-10-25', 50)], TODAY);
    expect(weeks.filter((w) => w.count > 0).map((w) => w.start)).toEqual(['2026-10-18', '2026-10-25']);
  });
});

describe('averages', () => {
  it('are null without feedback', () => {
    expect(averages([done('2026-12-14')])).toEqual({ percent: null, difficulty: null });
  });
});

describe('difficultyCounts', () => {
  it('counts each rating, leaving out workouts without one', () => {
    expect(
      difficultyCounts([done(TODAY, 50, 1), done(TODAY, 75, 4), done(TODAY, 100, 4), done(TODAY)]),
    ).toEqual([1, 0, 0, 2, 0]);
  });
});

describe('traineeStats', () => {
  it('counts the last 30 days, today included, for that trainee only', () => {
    const workouts = [
      done('2026-12-18', 100, 2),
      done('2026-11-19', 50, 4), // the 30th day
      done('2026-11-18', 75, 3), // one day too old to be recent, still averaged
      done('2026-12-17', 25, 5, 'b@x.com'),
    ];
    const row = traineeStats({ email: 'a@x.com', lastPerformedOn: startOfIsraelDay(TODAY) }, workouts, TODAY);
    expect(row).toEqual({ recent: 2, percent: 75, difficulty: 3, sinceLast: 0 });
  });

  it('handles a trainee who never trained', () => {
    expect(traineeStats({ email: 'new@x.com', lastPerformedOn: null }, [], TODAY)).toEqual({
      recent: 0,
      percent: null,
      difficulty: null,
      sinceLast: null,
    });
  });
});
