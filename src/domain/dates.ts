// Calendar days are counted in Israel time, whatever the device's time zone.
// A day is passed around as a DayKey ('YYYY-MM-DD') and stored in Firestore as the
// instant its Israel day starts, so the security rules can compare plain timestamps.

export const ISRAEL_TIME_ZONE = 'Asia/Jerusalem';

/** 'YYYY-MM-DD' in Israel time. */
export type DayKey = string;

const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const partsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: ISRAEL_TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

function israelWallClock(instant: Date) {
  const parts = partsFormatter.formatToParts(instant);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value);
  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    hour: read('hour') % 24,
    minute: read('minute'),
    second: read('second'),
  };
}

/** Israel's offset from UTC at this instant, in minutes (120 in winter, 180 in summer). */
function israelOffsetMinutes(instant: Date): number {
  const w = israelWallClock(instant);
  const wallAsUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  const wholeSeconds = Math.floor(instant.getTime() / 1000) * 1000;
  return Math.round((wallAsUtc - wholeSeconds) / 60000);
}

function pad(n: number, width = 2): string {
  return String(n).padStart(width, '0');
}

export function isDayKey(value: string): value is DayKey {
  if (!DAY_KEY_PATTERN.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** The Israel calendar day of an instant. */
export function israelDayKey(instant: Date): DayKey {
  const w = israelWallClock(instant);
  return `${pad(w.year, 4)}-${pad(w.month)}-${pad(w.day)}`;
}

/** The instant an Israel calendar day starts (00:00 Israel time). */
export function startOfIsraelDay(day: DayKey): Date {
  if (!isDayKey(day)) throw new Error(`Not a day key: ${day}`);
  const [y, m, d] = day.split('-').map(Number);
  const utcMidnight = Date.UTC(y, m - 1, d);
  // Israel changes clocks at 02:00, never at midnight, so one correction pass is enough.
  const firstGuess = utcMidnight - israelOffsetMinutes(new Date(utcMidnight)) * 60000;
  return new Date(utcMidnight - israelOffsetMinutes(new Date(firstGuess)) * 60000);
}

/** Calendar arithmetic on day keys. */
export function addDays(day: DayKey, days: number): DayKey {
  if (!isDayKey(day)) throw new Error(`Not a day key: ${day}`);
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** Whole calendar days from one day to a later one; negative when it is earlier. */
export function daysBetween(from: DayKey, to: DayKey): number {
  if (!isDayKey(from) || !isDayKey(to)) throw new Error(`Not a day key: ${from}, ${to}`);
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000); // both read as UTC midnight
}

export interface DayRange {
  min: DayKey;
  max: DayKey;
}

/**
 * The days a trainee may pick as the day they performed their open workout (ADR-008, ADR-016):
 * not before their latest performed workout (or the day they joined, if none),
 * not before the day the workout was written, and not after today.
 */
export function allowedPerformedRange(
  trainee: { lastPerformedOn: Date | null; joinedOn: Date },
  workout: { writtenOn: Date },
  now: Date,
): DayRange {
  const max = israelDayKey(now);
  const afterLast = israelDayKey(trainee.lastPerformedOn ?? trainee.joinedOn);
  const written = israelDayKey(workout.writtenOn);
  // DayKeys compare correctly as strings.
  const min = afterLast > written ? afterLast : written;
  return { min: min > max ? max : min, max };
}

export function isDayInRange(day: DayKey, range: DayRange): boolean {
  return isDayKey(day) && day >= range.min && day <= range.max;
}
