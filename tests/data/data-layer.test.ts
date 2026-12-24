// Data-layer tests against the Firestore emulator, with the real security rules loaded.
// Each test signs in as a coach or trainee, so it also proves the writes the app sends pass the rules.
// Run with: npm run test:emulator
import { readFileSync } from 'node:fs';
import {
  assertFails,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { Timestamp, doc, setDoc, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDays, israelDayKey } from '../../src/domain/dates.ts';
import { insertTemplate } from '../../src/domain/templates.ts';
import { workoutQueue } from '../../src/domain/coach.ts';
import { DataError } from '../../src/data/errors.ts';
import { resolveRole } from '../../src/data/roles.ts';
import {
  addTrainee,
  deleteTraineeWithoutHistory,
  getTrainee,
  listTrainees,
  updateTrainee,
} from '../../src/data/trainees.ts';
import {
  confirmWorkout,
  deleteOpenWorkout,
  editOpenWorkout,
  enterPastWorkout,
  getOpenWorkout,
  getTimeline,
  listPerformedSince,
  planWorkout,
} from '../../src/data/workouts.ts';
import { watchOpenWorkouts, watchTimeline, type LiveTimeline } from '../../src/data/watch.ts';
import { createTemplate, deleteTemplate, listTemplates, updateTemplate } from '../../src/data/templates.ts';
import { addCoach, listCoaches, removeCoach } from '../../src/data/coaches.ts';
import {
  addCoachNote,
  deleteCoachNote,
  listCoachNotes,
  updateCoachNote,
} from '../../src/data/coachNotes.ts';

const MAYA = 'maya@example.com';
const DANIEL = 'daniel@example.com';
const YAEL = 'yael@example.com';
const DANA = 'dana@example.com';
const OMER = 'omer@example.com';

// Who the workouts are credited to: the same account the rules see (see `as`).
const MAYA_AUTHOR = { uid: `uid-${MAYA}`, name: 'מאיה' };

const today = israelDayKey(new Date());

let env: RulesTestEnvironment;

function as(email: string): Firestore {
  return env
    .authenticatedContext(`uid-${email}`, { email, email_verified: true })
    .firestore() as unknown as Firestore;
}

async function expectDataError(promise: Promise<unknown>, code: DataError['code']) {
  await expect(promise).rejects.toSatisfy((e) => e instanceof DataError && e.code === code);
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-climbing-desh',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore() as unknown as Firestore;
    const now = Timestamp.now();
    await setDoc(doc(db, 'coaches', MAYA), { name: 'מאיה', email: MAYA, manager: true, createdAt: now });
    await setDoc(doc(db, 'coaches', DANIEL), {
      name: 'דניאל',
      email: DANIEL,
      manager: true,
      protected: true,
      createdAt: now,
    });
    await setDoc(doc(db, 'coaches', YAEL), { name: 'יעל', email: YAEL, createdAt: now });
  });
});

describe('roles', () => {
  it('tells coaches, trainees and unknown people apart', async () => {
    await addTrainee(as(MAYA), { name: 'דנה', email: DANA });

    const maya = await resolveRole(as(MAYA), MAYA);
    expect(maya).toMatchObject({ kind: 'coach', coach: { manager: true, protected: false } });
    const daniel = await resolveRole(as(DANIEL), 'Daniel@Example.com');
    expect(daniel).toMatchObject({ kind: 'coach', coach: { manager: true, protected: true } });
    expect(await resolveRole(as(DANA), DANA)).toMatchObject({ kind: 'trainee', trainee: { name: 'דנה' } });
    expect(await resolveRole(as(OMER), OMER)).toEqual({ kind: 'none', email: OMER });
  });
});

describe('trainees', () => {
  it('a coach adds, renames, archives and lists trainees', async () => {
    const db = as(YAEL);
    await addTrainee(db, { name: '  דנה ', email: ' Dana@Example.com ' });
    await addTrainee(db, { name: 'אלון', email: 'alon@example.com' });
    await updateTrainee(db, DANA, { name: 'דנה כהן', active: false });

    const list = await listTrainees(db);
    expect(list.map((t) => t.name)).toEqual(['אלון', 'דנה כהן']);
    const dana = await getTrainee(db, DANA);
    expect(dana).toMatchObject({ email: DANA, active: false, lastPerformedOn: null, openWorkoutId: null });
    expect(israelDayKey(dana!.joinedOn)).toBe(today);
  });

  it('refuses a duplicate email and invalid input', async () => {
    const db = as(MAYA);
    await addTrainee(db, { name: 'דנה', email: DANA });
    await expectDataError(addTrainee(db, { name: 'דנה 2', email: DANA }), 'already-exists');
    await expectDataError(addTrainee(db, { name: 'x', email: 'not-an-email' }), 'invalid-input');
    await expectDataError(addTrainee(db, { name: '  ', email: OMER }), 'invalid-input');
  });

  it('deletes only a trainee without history', async () => {
    const db = as(MAYA);
    await addTrainee(db, { name: 'דנה', email: DANA });
    await addTrainee(db, { name: 'עומר', email: OMER });
    await enterPastWorkout(db, MAYA_AUTHOR, OMER, { text: 'אימון', performedDay: addDays(today, -1) });
    await deleteTraineeWithoutHistory(db, DANA);
    expect(await getTrainee(db, DANA)).toBeNull();
    await assertFails(deleteTraineeWithoutHistory(db, OMER));
  });
});

describe('the workout cycle', () => {
  it('coach writes from a template, trainee confirms, coach sees the feedback and the queue', async () => {
    const coach = as(MAYA);
    await addTrainee(coach, { name: 'דנה', email: DANA });
    const templateId = await createTemplate(coach, { name: 'כוח', text: 'תלייה 5x10' });
    const [template] = await listTemplates(coach);
    const text = insertTemplate('חימום 15 דק׳', template.text);
    const workoutId = await planWorkout(coach, MAYA_AUTHOR, DANA, { text, templateId });

    // The trainee opens the page.
    const trainee = as(DANA);
    const role = await resolveRole(trainee, DANA);
    if (role.kind !== 'trainee') throw new Error('expected a trainee');
    const open = await getOpenWorkout(trainee, role.trainee);
    expect(open).toMatchObject({ id: workoutId, status: 'open', authorName: 'מאיה', text: 'חימום 15 דק׳\n\nתלייה 5x10', templateId });
    expect(israelDayKey(open!.writtenOn)).toBe(today);

    await confirmWorkout(trainee, role.trainee, open!, {
      lines: [
        { done: true, note: ' קשה באצבעות ' },
        { done: false, note: '' },
      ],
      difficulty: 4,
      performedDay: today,
    });

    // The coach sees it done, with the feedback, and the trainee back in the queue.
    const after = await getTrainee(coach, DANA);
    expect(after).toMatchObject({ openWorkoutId: null });
    expect(israelDayKey(after!.lastPerformedOn!)).toBe(today);
    const { done } = await getTimeline(coach, DANA);
    expect(done).toHaveLength(1);
    expect(done[0]).toMatchObject({
      id: workoutId,
      kind: 'planned',
      status: 'done',
      feedback: { percent: 50, difficulty: 4, lines: [{ done: true, note: 'קשה באצבעות' }, { done: false }] },
    });
    expect(workoutQueue(await listTrainees(coach)).map((t) => t.email)).toEqual([DANA]);
  });

  it('a coach can also be a trainee, and confirms what another coach wrote (ADR-027)', async () => {
    await addTrainee(as(MAYA), { name: 'יעל', email: YAEL });
    const id = await planWorkout(as(MAYA), MAYA_AUTHOR, YAEL, { text: 'אימון ליעל' });
    const yael = as(YAEL);
    expect((await resolveRole(yael, YAEL)).kind).toBe('coach');
    const trainee = (await getTrainee(yael, YAEL))!;
    const open = (await getOpenWorkout(yael, trainee))!;
    await confirmWorkout(yael, trainee, open, { lines: [{ done: true, note: '' }], difficulty: 3, performedDay: today });
    expect((await getTimeline(as(MAYA), YAEL)).done[0]).toMatchObject({ id, status: 'done', authorName: 'מאיה' });
    expect((await getTrainee(yael, YAEL))!.openWorkoutId).toBeNull();
  });

  it('refuses a second open workout, and allows one after the first is deleted', async () => {
    const coach = as(MAYA);
    await addTrainee(coach, { name: 'דנה', email: DANA });
    const first = await planWorkout(coach, MAYA_AUTHOR, DANA, { text: 'אימון א' });
    await assertFails(planWorkout(coach, MAYA_AUTHOR, DANA, { text: 'אימון ב' }));
    await editOpenWorkout(coach, DANA, first, 'אימון א מתוקן');
    expect((await getOpenWorkout(coach, (await getTrainee(coach, DANA))!))?.text).toBe('אימון א מתוקן');
    await deleteOpenWorkout(coach, DANA, first);
    await planWorkout(coach, MAYA_AUTHOR, DANA, { text: 'אימון ב' });
  });

  it('checks the feedback before writing, with the fields that are wrong', async () => {
    const coach = as(MAYA);
    await addTrainee(coach, { name: 'דנה', email: DANA });
    await planWorkout(coach, MAYA_AUTHOR, DANA, { text: 'אימון' });
    const db = as(DANA);
    const trainee = (await getTrainee(db, DANA))!;
    const open = (await getOpenWorkout(db, trainee))!;

    const attempt = () =>
      confirmWorkout(db, trainee, open, {
        lines: [], // the workout has one line
        difficulty: 3,
        performedDay: addDays(today, -1), // before the workout was written
      });
    expect(attempt).toThrow(DataError);
    try {
      attempt();
    } catch (e) {
      expect((e as DataError).fields).toEqual(['lines', 'performedDay']);
    }
  });

  it('a coach enters a past workout without touching the open one', async () => {
    const coach = as(MAYA);
    await addTrainee(coach, { name: 'דנה', email: DANA });
    const openId = await planWorkout(coach, MAYA_AUTHOR, DANA, { text: 'הבא' });
    await enterPastWorkout(coach, MAYA_AUTHOR, DANA, { text: 'ניתן בעל-פה', performedDay: today });
    await enterPastWorkout(coach, MAYA_AUTHOR, DANA, { text: 'ישן יותר', performedDay: addDays(today, -3) });

    const trainee = (await getTrainee(coach, DANA))!;
    expect(trainee.openWorkoutId).toBe(openId);
    expect(israelDayKey(trainee.lastPerformedOn!)).toBe(today); // the older entry did not move it back
    const { done } = await getTimeline(as(DANA), DANA);
    expect(done.map((w) => [w.text, w.kind, w.feedback])).toEqual([
      ['ניתן בעל-פה', 'past', null],
      ['ישן יותר', 'past', null],
    ]);
    await expectDataError(
      enterPastWorkout(coach, MAYA_AUTHOR, DANA, { text: 'עתיד', performedDay: addDays(today, 1) }),
      'invalid-input',
    );
  });

  it('pages through a long history, newest first', async () => {
    const coach = as(MAYA);
    await addTrainee(coach, { name: 'דנה', email: DANA });
    for (let i = 1; i <= 5; i++) {
      await enterPastWorkout(coach, MAYA_AUTHOR, DANA, { text: `אימון ${i}`, performedDay: addDays(today, i - 6) });
    }
    const first = await getTimeline(coach, DANA, { pageSize: 2 });
    expect(first.done.map((w) => w.text)).toEqual(['אימון 5', 'אימון 4']);
    const second = await getTimeline(coach, DANA, { pageSize: 2, olderThan: first.olderCursor });
    expect(second.done.map((w) => w.text)).toEqual(['אימון 3', 'אימון 2']);
    const third = await getTimeline(coach, DANA, { pageSize: 2, olderThan: second.olderCursor });
    expect(third.done.map((w) => w.text)).toEqual(['אימון 1']);
    expect(third.olderCursor).toBeNull();
  });

  it('gives the trainee a live timeline, oldest first, and refuses anyone else', async () => {
    const coach = as(MAYA);
    await addTrainee(coach, { name: 'דנה', email: DANA });
    await addTrainee(coach, { name: 'עומר', email: OMER });
    for (let i = 1; i <= 3; i++) {
      await enterPastWorkout(coach, MAYA_AUTHOR, DANA, { text: `אימון ${i}`, performedDay: addDays(today, i - 4) });
    }
    const watch = (email: string, count: number) => {
      let stop = () => {};
      return new Promise<LiveTimeline>((resolve, reject) => {
        stop = watchTimeline(as(email), DANA, count, resolve, reject);
      }).finally(() => stop());
    };
    const two = await watch(DANA, 2);
    expect(two.done.map((w) => w.text)).toEqual(['אימון 2', 'אימון 3']);
    expect(two.hasOlder).toBe(true);
    expect(two.done.some((w) => w.unsent)).toBe(false);
    expect((await watch(DANA, 3)).hasOlder).toBe(false);
    await assertFails(watch(OMER, 2));
  });

  it('gives coaches every open workout, live, and refuses trainees', async () => {
    const coach = as(MAYA);
    await addTrainee(coach, { name: 'דנה', email: DANA });
    await addTrainee(coach, { name: 'עומר', email: OMER });
    await planWorkout(coach, MAYA_AUTHOR, DANA, { text: 'פתוח' });
    await enterPastWorkout(coach, MAYA_AUTHOR, OMER, { text: 'בוצע', performedDay: today });
    const watch = (email: string) => {
      let stop = () => {};
      return new Promise<string[]>((resolve, reject) => {
        stop = watchOpenWorkouts(as(email), (all) => resolve(all.map((w) => w.traineeEmail)), reject);
      }).finally(() => stop());
    };
    expect(await watch(YAEL)).toEqual([DANA]);
    await assertFails(watch(DANA));
  });

  it('lists workouts performed since a day, across trainees, for the statistics page', async () => {
    const coach = as(MAYA);
    await addTrainee(coach, { name: 'דנה', email: DANA });
    await addTrainee(coach, { name: 'עומר', email: OMER });
    await enterPastWorkout(coach, MAYA_AUTHOR, DANA, { text: 'חדש', performedDay: addDays(today, -2) });
    await enterPastWorkout(coach, MAYA_AUTHOR, OMER, { text: 'חדש', performedDay: addDays(today, -1) });
    await enterPastWorkout(coach, MAYA_AUTHOR, OMER, { text: 'ישן', performedDay: addDays(today, -40) });
    await planWorkout(coach, MAYA_AUTHOR, DANA, { text: 'פתוח' });

    const recent = await listPerformedSince(coach, addDays(today, -30));
    expect(recent.map((w) => w.traineeEmail).sort()).toEqual([DANA, OMER]);
    await assertFails(listPerformedSince(as(DANA), addDays(today, -30)));
  });
});

describe('templates', () => {
  it('a coach creates, renames, edits and deletes templates', async () => {
    const db = as(YAEL);
    const id = await createTemplate(db, { name: 'סיבולת', text: '4x4' });
    await createTemplate(db, { name: 'אצבעות', text: 'תלייה' });
    await updateTemplate(db, id, { name: 'סיבולת 4x4', text: '4x4 בולדרים' });
    expect((await listTemplates(db)).map((t) => [t.name, t.text])).toEqual([
      ['אצבעות', 'תלייה'],
      ['סיבולת 4x4', '4x4 בולדרים'],
    ]);
    await deleteTemplate(db, id);
    expect(await listTemplates(db)).toHaveLength(1);
    await expectDataError(createTemplate(db, { name: '', text: 'x' }), 'invalid-input');
  });
});

describe('coaches', () => {
  it('a manager adds and removes coaches; a regular coach cannot', async () => {
    const manager = as(MAYA);
    await addCoach(manager, { name: 'נועה', email: 'noa@example.com' });
    await expectDataError(addCoach(manager, { name: 'נועה', email: 'noa@example.com' }), 'already-exists');
    expect((await listCoaches(manager)).map((c) => c.email)).toContain('noa@example.com');
    expect(await resolveRole(as('noa@example.com'), 'noa@example.com')).toMatchObject({ kind: 'coach' });

    await removeCoach(manager, 'noa@example.com');
    expect(await resolveRole(as('noa@example.com'), 'noa@example.com')).toMatchObject({ kind: 'none' });

    await assertFails(addCoach(as(YAEL), { name: 'x', email: 'x@example.com' }));
    await assertFails(removeCoach(manager, DANIEL));
  });
});

describe('coach notes', () => {
  it('coaches share notes about a trainee; the trainee can never list them', async () => {
    await addTrainee(as(MAYA), { name: 'דנה', email: DANA });
    const first = await addCoachNote(as(MAYA), { email: MAYA, name: 'מאיה' }, DANA, 'כאב בכתף');
    await addCoachNote(as(YAEL), { email: YAEL, name: 'יעל' }, DANA, 'השתפרה בקרסים');

    const notes = await listCoachNotes(as(YAEL), DANA);
    expect(notes.map((n) => [n.authorName, n.text])).toEqual([
      ['יעל', 'השתפרה בקרסים'],
      ['מאיה', 'כאב בכתף'],
    ]);

    await updateCoachNote(as(MAYA), first, 'כאב בכתף, להוריד עומס');
    await assertFails(updateCoachNote(as(YAEL), first, 'לא שלי'));
    await deleteCoachNote(as(YAEL), first);
    expect(await listCoachNotes(as(MAYA), DANA)).toHaveLength(1);

    await assertFails(listCoachNotes(as(DANA), DANA));
  });
});
