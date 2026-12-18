import { addDays, type DayKey, type DayRange } from '../domain/dates.ts';

const WEEKDAYS = ['יום א׳', 'יום ב׳', 'יום ג׳', 'יום ד׳', 'יום ה׳', 'יום ו׳', 'שבת'];

/** 'יום ו׳, 18.12', with the year when it is not the current one. */
export function formatDay(day: DayKey, today: DayKey): string {
  const [y, m, d] = day.split('-').map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  const year = day.slice(0, 4) === today.slice(0, 4) ? '' : `.${y}`;
  return `${weekday}, ${d}.${m}${year}`;
}

/** How long an open workout has been waiting, for the trainee list. */
export function openFor(days: number): string {
  if (days <= 0) return 'נכתב היום';
  if (days === 1) return 'פתוח יום';
  if (days === 2) return 'פתוח יומיים';
  return days <= 10 ? `פתוח ${days} ימים` : `פתוח ${days} יום`;
}

/** The parts of a day for the timeline's narrow column; the year only when it is not the current one. */
export function shortDay(day: DayKey, today: DayKey): { date: string; weekday: string; year: string } {
  const [y, m, d] = day.split('-').map(Number);
  return {
    date: `${d}.${m}`,
    weekday: WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()],
    year: day.slice(0, 4) === today.slice(0, 4) ? '' : String(y),
  };
}

export interface DayChoices {
  /** Days offered as buttons, newest first. */
  days: { day: DayKey; label: string }[];
  /** True when the range has more days than buttons: offer a date picker too. */
  more: boolean;
}

/** The days to offer in the confirm flow: all of them when few, otherwise today and yesterday. */
export function dayChoices(range: DayRange): DayChoices {
  const all: DayKey[] = [];
  for (let day = range.max; day >= range.min && all.length < 5; day = addDays(day, -1)) all.push(day);
  const more = all.length > 4;
  const days = (more ? all.slice(0, 2) : all).map((day, i) => ({
    day,
    label: `${['היום, ', 'אתמול, '][i] ?? ''}${formatDay(day, range.max)}`,
  }));
  return { days, more };
}
