import { describe, expect, it } from 'vitest';
import { nextInQueue, workoutQueue, type TraineeListItem } from './coach.ts';

const t = (
  email: string,
  name: string,
  lastPerformedOn: string | null,
  openWorkoutId: string | null = null,
  active = true,
): TraineeListItem => ({
  email,
  name,
  active,
  openWorkoutId,
  lastPerformedOn: lastPerformedOn ? new Date(lastPerformedOn) : null,
});

const trainees = [
  t('a@x.com', 'אלון', '2026-12-10'),
  t('b@x.com', 'בר', '2026-12-14'),
  t('c@x.com', 'גל', '2026-12-14'),
  t('d@x.com', 'דנה', '2026-12-14', 'w1'), // has an open workout
  t('e@x.com', 'הדר', null), // never trained
  t('f@x.com', 'ורד', '2026-12-15', null, false), // archived
];

describe('workoutQueue', () => {
  it('lists active trainees without an open workout, most recently trained first, then by name', () => {
    expect(workoutQueue(trainees).map((x) => x.name)).toEqual(['בר', 'גל', 'אלון', 'הדר']);
  });
});

describe('nextInQueue', () => {
  it('skips the trainee just written for', () => {
    expect(nextInQueue(trainees, 'b@x.com')?.name).toBe('גל');
  });

  it('goes on down the list, then around, so a skipped trainee does not come up at once', () => {
    expect(nextInQueue(trainees, 'c@x.com')?.name).toBe('אלון');
    expect(nextInQueue(trainees, 'e@x.com')?.name).toBe('בר');
  });

  it('starts from the top for a trainee who is not waiting', () => {
    expect(nextInQueue(trainees, 'd@x.com')?.name).toBe('בר');
  });

  it('returns null when nobody else is waiting', () => {
    expect(nextInQueue([t('a@x.com', 'אלון', '2026-12-10')], 'a@x.com')).toBeNull();
  });
});
