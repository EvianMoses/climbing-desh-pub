import { createContext, useContext, useEffect, useState } from 'react';
import type { Unsubscribe } from 'firebase/firestore';
import type { CoachRecord, TemplateRecord, TraineeRecord, WorkoutRecord } from '../../data/records.ts';
import { watchOpenWorkouts } from '../../data/watch.ts';
import { daysBetween, israelDayKey } from '../../domain/dates.ts';
import type { Author } from '../../domain/types.ts';
import { db } from '../../firebase.ts';
import type { Route } from '../../ui/route.ts';

export interface CoachData {
  coach: CoachRecord;
  /** The signed-in coach, as saved on the workouts they write. */
  author: Author;
  trainees: TraineeRecord[];
  templates: TemplateRecord[];
  /**
   * Follows a save that the page does not wait for: it already shows on this device, and goes out
   * when there is reception. If the server refuses it, the coach is told wherever they are by then.
   */
  follow: (saving: Promise<unknown>, problem: string, where?: Route) => void;
  /** Opens the coach's own trainee page. Null when they are not a trainee too (ADR-027). */
  onTrainee: (() => void) | null;
}

export const CoachContext = createContext<CoachData | null>(null);

export function useCoach(): CoachData {
  const data = useContext(CoachContext);
  if (!data) throw new Error('Outside the coach app');
  return data;
}

/** The latest value from one of the watch functions; undefined until it arrives. `key` says what is watched. */
export function useLive<T>(
  watch: (next: (value: T) => void, onError: (error: Error) => void) => Unsubscribe,
  key: string,
): T | undefined {
  const [value, setValue] = useState<T>();
  useEffect(() => watch(setValue, console.error), [key]);
  return value;
}

/** Open this many days, and the trainee has probably stopped coming. */
export const LATE_DAYS = 10;

/** How many days a trainee's open workout has been waiting; null without one, or until it is known. */
export function useOpenDays(): (trainee: TraineeRecord) => number | null {
  const workouts = useLive<WorkoutRecord[]>((next, onError) => watchOpenWorkouts(db, next, onError), 'open');
  const today = israelDayKey(new Date());
  return (trainee) => {
    const open = workouts?.find((w) => w.traineeEmail === trainee.email && w.id === trainee.openWorkoutId);
    return open ? daysBetween(israelDayKey(open.writtenOn), today) : null;
  };
}
