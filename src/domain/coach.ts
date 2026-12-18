// Ordering for the coach's trainee list (docs/SCREENS.md, C1) and the
// "save and go to the next trainee" flow (docs/SCREENS.md, C3).

export interface TraineeListItem {
  email: string;
  name: string;
  active: boolean;
  openWorkoutId: string | null;
  lastPerformedOn: Date | null;
}

/** Active, and confirmed their last workout: a coach should write them a new one. */
export function needsNewWorkout(trainee: TraineeListItem): boolean {
  return trainee.active && trainee.openWorkoutId === null;
}

const byName = (a: TraineeListItem, b: TraineeListItem) => a.name.localeCompare(b.name, 'he');

/** Trainees who need a new workout: most recently trained first, then by name. */
export function workoutQueue<T extends TraineeListItem>(trainees: T[]): T[] {
  return trainees.filter(needsNewWorkout).sort((a, b) => {
    const at = a.lastPerformedOn?.getTime() ?? -Infinity;
    const bt = b.lastPerformedOn?.getTime() ?? -Infinity;
    return at !== bt ? bt - at : byName(a, b);
  });
}

/**
 * The next trainee to write for after `currentEmail`: the one below them, then around from the
 * top, so a trainee the coach passed over does not come up again at once. Null when nobody else
 * is waiting.
 */
export function nextInQueue<T extends TraineeListItem>(trainees: T[], currentEmail: string): T | null {
  const queue = workoutQueue(trainees);
  const at = queue.findIndex((t) => t.email === currentEmail);
  return [...queue.slice(at + 1), ...queue.slice(0, Math.max(at, 0))][0] ?? null;
}
