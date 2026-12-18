import { describe, expect, it } from 'vitest';
import {
  addDays,
  allowedPerformedRange,
  daysBetween,
  isDayInRange,
  isDayKey,
  israelDayKey,
  startOfIsraelDay,
} from './dates.ts';

describe('israelDayKey', () => {
  it('rolls over at Israel midnight in winter (UTC+2)', () => {
    expect(israelDayKey(new Date('2026-12-14T21:59:59Z'))).toBe('2026-12-14');
    expect(israelDayKey(new Date('2026-12-14T22:00:00Z'))).toBe('2026-12-15');
  });

  it('rolls over at Israel midnight in summer (UTC+3)', () => {
    expect(israelDayKey(new Date('2026-07-01T20:59:59Z'))).toBe('2026-07-01');
    expect(israelDayKey(new Date('2026-07-01T21:00:00Z'))).toBe('2026-07-02');
  });
});

describe('daysBetween', () => {
  it('counts calendar days, across a clock change and a year', () => {
    expect(daysBetween('2026-12-06', '2026-12-18')).toBe(12);
    expect(daysBetween('2026-03-26', '2026-03-28')).toBe(2);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2026-12-18', '2026-12-18')).toBe(0);
  });
});

describe('startOfIsraelDay', () => {
  it('returns Israel midnight in winter and summer', () => {
    expect(startOfIsraelDay('2026-12-15').toISOString()).toBe('2026-12-14T22:00:00.000Z');
    expect(startOfIsraelDay('2026-07-02').toISOString()).toBe('2026-07-01T21:00:00.000Z');
  });

  it('handles the days around the 2026 clock changes', () => {
    // Summer time starts Friday 27.3.2026 at 02:00; winter time returns Sunday 25.10.2026 at 02:00.
    expect(startOfIsraelDay('2026-03-27').toISOString()).toBe('2026-03-26T22:00:00.000Z');
    expect(startOfIsraelDay('2026-03-28').toISOString()).toBe('2026-03-27T21:00:00.000Z');
    expect(startOfIsraelDay('2026-10-25').toISOString()).toBe('2026-10-24T21:00:00.000Z');
    expect(startOfIsraelDay('2026-10-26').toISOString()).toBe('2026-10-25T22:00:00.000Z');
  });

  it('round-trips with israelDayKey for every day of 2026 and 2027', () => {
    let day = '2026-01-01';
    while (day < '2028-01-01') {
      const start = startOfIsraelDay(day);
      expect(israelDayKey(start)).toBe(day);
      expect(israelDayKey(new Date(start.getTime() - 1))).toBe(addDays(day, -1));
      day = addDays(day, 1);
    }
  });

  it('rejects malformed days', () => {
    expect(() => startOfIsraelDay('2026-02-30')).toThrow();
    expect(() => startOfIsraelDay('15.12.2026')).toThrow();
  });
});

describe('addDays and isDayKey', () => {
  it('crosses month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('validates real calendar days', () => {
    expect(isDayKey('2028-02-29')).toBe(true);
    expect(isDayKey('2026-02-29')).toBe(false);
    expect(isDayKey('2026-1-05')).toBe(false);
  });
});

describe('allowedPerformedRange', () => {
  const now = new Date('2026-12-15T10:00:00Z');
  const day = (key: string) => startOfIsraelDay(key);

  it('runs from the last performed workout to today when the workout was written earlier', () => {
    const range = allowedPerformedRange(
      { lastPerformedOn: day('2026-12-08'), joinedOn: day('2026-11-01') },
      { writtenOn: day('2026-12-05') },
      now,
    );
    expect(range).toEqual({ min: '2026-12-08', max: '2026-12-15' });
  });

  it('starts at the day the workout was written when that is later (ADR-016)', () => {
    const range = allowedPerformedRange(
      { lastPerformedOn: day('2026-12-08'), joinedOn: day('2026-11-01') },
      { writtenOn: day('2026-12-12') },
      now,
    );
    expect(range).toEqual({ min: '2026-12-12', max: '2026-12-15' });
  });

  it('starts at the joining day before the first workout', () => {
    const range = allowedPerformedRange(
      { lastPerformedOn: null, joinedOn: day('2026-12-01') },
      { writtenOn: day('2026-11-30') },
      now,
    );
    expect(range).toEqual({ min: '2026-12-01', max: '2026-12-15' });
  });

  it('never has min after max, even if the device clock is behind', () => {
    const range = allowedPerformedRange(
      { lastPerformedOn: day('2026-12-20'), joinedOn: day('2026-12-01') },
      { writtenOn: day('2026-12-20') },
      now,
    );
    expect(range).toEqual({ min: '2026-12-15', max: '2026-12-15' });
  });

  it('includes both ends and nothing outside them', () => {
    const range = { min: '2026-12-08', max: '2026-12-15' };
    expect(isDayInRange('2026-12-08', range)).toBe(true);
    expect(isDayInRange('2026-12-15', range)).toBe(true);
    expect(isDayInRange('2026-12-07', range)).toBe(false);
    expect(isDayInRange('2026-12-16', range)).toBe(false);
    expect(isDayInRange('garbage', range)).toBe(false);
  });
});
