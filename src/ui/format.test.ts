import { describe, expect, it } from 'vitest';
import { dayChoices, formatDay, openFor, shortDay } from './format.ts';

describe('formatDay', () => {
  it('shows weekday and date, with the year only when it differs', () => {
    expect(formatDay('2026-12-18', '2026-12-18')).toBe('יום ו׳, 18.12');
    expect(formatDay('2026-12-19', '2026-12-20')).toBe('שבת, 19.12');
    expect(formatDay('2026-12-30', '2027-01-02')).toBe('יום ד׳, 30.12.2026');
  });
});

describe('shortDay', () => {
  it('splits a day for the timeline, with the year only when it differs', () => {
    expect(shortDay('2026-12-08', '2026-12-18')).toEqual({ date: '8.12', weekday: 'יום ג׳', year: '' });
    expect(shortDay('2026-12-30', '2027-01-02')).toEqual({ date: '30.12', weekday: 'יום ד׳', year: '2026' });
  });
});

describe('openFor', () => {
  it('counts days the way Hebrew does', () => {
    expect([0, 1, 2, 5, 12].map(openFor)).toEqual([
      'נכתב היום',
      'פתוח יום',
      'פתוח יומיים',
      'פתוח 5 ימים',
      'פתוח 12 יום',
    ]);
  });
});

describe('dayChoices', () => {
  it('offers every day of a short range, newest first', () => {
    const { days, more } = dayChoices({ min: '2026-12-16', max: '2026-12-18' });
    expect(days.map((d) => d.label)).toEqual([
      'היום, יום ו׳, 18.12',
      'אתמול, יום ה׳, 17.12',
      'יום ד׳, 16.12',
    ]);
    expect(more).toBe(false);
  });

  it('offers only today when the workout was written today', () => {
    expect(dayChoices({ min: '2026-12-18', max: '2026-12-18' })).toEqual({
      days: [{ day: '2026-12-18', label: 'היום, יום ו׳, 18.12' }],
      more: false,
    });
  });

  it('offers today, yesterday and a date picker for a long range', () => {
    const { days, more } = dayChoices({ min: '2026-12-01', max: '2026-12-18' });
    expect(days.map((d) => d.day)).toEqual(['2026-12-18', '2026-12-17']);
    expect(more).toBe(true);
  });
});
