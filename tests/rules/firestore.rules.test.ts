// Security-rules tests against the Firestore emulator. Run with: npm run test:rules
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Timestamp,
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { addDays, israelDayKey, startOfIsraelDay } from '../../src/domain/dates.ts';

const MAYA = 'maya@example.com'; // manager
const DANIEL = 'daniel@example.com'; // manager, protected
const YAEL = 'yael@example.com'; // regular coach, can be removed
const ALICE = 'alice@example.com'; // last trained 7 days ago; open w2 written that same day
const BOB = 'bob@example.com'; // joined, never trained, nothing open
const CAROL = 'carol@example.com'; // archived, with an open workout c1
const DAVE = 'dave@example.com'; // last trained 7 days ago; open d1 written 3 days ago
const ERIN = 'erin@example.com'; // joined 5 days ago, never trained; open e1 seeded as written earlier
const STRANGER = 'stranger@example.com';

const today = israelDayKey(new Date());
const day = (offset: number) => Timestamp.fromDate(startOfIsraelDay(addDays(today, offset)));
const LAST = day(-7);
const JOINED = day(-14);

let env: RulesTestEnvironment;

function as(email: string, verified = true): Firestore {
  return env
    .authenticatedContext(`uid-${email}`, { email, email_verified: verified })
    .firestore() as unknown as Firestore;
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-climbing-desh',
    // RULES_FILE lets a deliberately broken copy be tested, to prove the tests catch it.
    firestore: { rules: readFileSync(process.env.RULES_FILE ?? 'firestore.rules', 'utf8') },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore() as unknown as Firestore;
    const coach = (email: string, extra: object = {}) =>
      setDoc(doc(db, 'coaches', email), { name: email, email, createdAt: JOINED, ...extra });
    await coach(MAYA, { manager: true });
    await coach(DANIEL, { manager: true, protected: true });
    await coach(YAEL);
    await setDoc(doc(db, 'templates', 't1'), { name: 'כוח', text: 'תלייה 5x10' });
    await setDoc(doc(db, 'coachNotes', 'n1'), {
      traineeEmail: ALICE,
      text: 'כאב בכתף, להוריד עומס',
      authorEmail: MAYA,
      authorName: 'מאיה',
      createdAt: day(-2),
      updatedAt: day(-2),
    });
    const trainee = (email: string, extra: object) =>
      setDoc(doc(db, 'trainees', email), {
        name: email,
        email,
        active: true,
        joinedOn: JOINED,
        lastPerformedOn: null,
        openWorkoutId: null,
        createdAt: JOINED,
        ...extra,
      });
    const workout = (email: string, id: string, extra: object) =>
      setDoc(doc(db, 'trainees', email, 'workouts', id), {
        kind: 'planned',
        text: 'אימון',
        status: 'open',
        authorUid: `uid-${YAEL}`,
        authorName: 'יעל',
        createdAt: JOINED,
        updatedAt: JOINED,
        ...extra,
      });
    await trainee(ALICE, { lastPerformedOn: LAST, openWorkoutId: 'w2' });
    await workout(ALICE, 'w1', {
      status: 'done',
      writtenOn: day(-9),
      performedOn: LAST,
      feedback: { percent: 100, difficulty: 3, confirmedAt: LAST },
    });
    await workout(ALICE, 'w2', { writtenOn: LAST });
    await trainee(BOB, {});
    await trainee(CAROL, { active: false, openWorkoutId: 'c1' });
    await workout(CAROL, 'c1', { writtenOn: day(-3) });
    await trainee(DAVE, { lastPerformedOn: LAST, openWorkoutId: 'd1' });
    await workout(DAVE, 'd1', { writtenOn: day(-3) });
    await trainee(ERIN, { joinedOn: day(-5), openWorkoutId: 'e1' });
    await workout(ERIN, 'e1', { writtenOn: day(-10) });
  });
});

/** The batch the trainee app sends when confirming the open workout. */
function confirm(
  db: Firestore,
  email: string,
  workoutId: string,
  performedOn: Timestamp,
  feedback: Record<string, unknown> = {},
  extra: { workout?: object; trainee?: object; before028?: boolean } = {},
) {
  const batch = writeBatch(db);
  const shape = extra.before028
    ? { percent: 75, difficulty: 3 }
    : { percent: 50, difficulty: 3, lines: [{ done: true }, { done: false, note: 'קשה' }] };
  batch.update(doc(db, 'trainees', email, 'workouts', workoutId), {
    status: 'done',
    performedOn,
    feedback: { ...shape, confirmedAt: serverTimestamp(), ...feedback },
    ...extra.workout,
  });
  batch.update(doc(db, 'trainees', email), {
    openWorkoutId: null,
    lastPerformedOn: performedOn,
    ...extra.trainee,
  });
  return batch.commit();
}

/** The batch the coach app sends when writing a trainee's next workout. */
function planWorkout(db: Firestore, email: string, workoutId: string, data: object = {}) {
  const batch = writeBatch(db);
  batch.set(doc(db, 'trainees', email, 'workouts', workoutId), {
    kind: 'planned',
    text: 'אימון חדש',
    status: 'open',
    authorUid: `uid-${MAYA}`,
    authorName: 'מאיה',
    writtenOn: day(0),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...data,
  });
  batch.update(doc(db, 'trainees', email), { openWorkoutId: workoutId });
  return batch.commit();
}

/** The batch the coach app sends when entering a workout the trainee already did. */
function enterPastWorkout(
  db: Firestore,
  email: string,
  workoutId: string,
  performedOn: Timestamp,
  options: { data?: object; updateTrainee?: boolean } = {},
) {
  const batch = writeBatch(db);
  batch.set(doc(db, 'trainees', email, 'workouts', workoutId), {
    kind: 'past',
    text: 'אימון שבוצע',
    status: 'done',
    authorUid: `uid-${MAYA}`,
    authorName: 'מאיה',
    writtenOn: day(0),
    performedOn,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...options.data,
  });
  if (options.updateTrainee ?? true) {
    batch.update(doc(db, 'trainees', email), { lastPerformedOn: performedOn });
  }
  return batch.commit();
}

describe('who can read what', () => {
  it('a trainee reads only their own document and workouts', async () => {
    const db = as(ALICE);
    await assertSucceeds(getDoc(doc(db, 'trainees', ALICE)));
    await assertSucceeds(getDocs(collection(db, 'trainees', ALICE, 'workouts')));
    await assertFails(getDoc(doc(db, 'trainees', BOB)));
    await assertFails(getDocs(collection(db, 'trainees', CAROL, 'workouts')));
    await assertFails(getDocs(collection(db, 'trainees')));
    await assertFails(getDocs(collectionGroup(db, 'workouts')));
    await assertFails(getDocs(collection(db, 'templates')));
    await assertFails(getDocs(collection(db, 'coaches')));
    await assertFails(getDoc(doc(db, 'coaches', MAYA)));
  });

  it('matches the email case-insensitively', async () => {
    await assertSucceeds(getDoc(doc(as('Alice@Example.com'), 'trainees', ALICE)));
  });

  it('a coach reads everything, including workouts across trainees and the coach list', async () => {
    const db = as(MAYA);
    await assertSucceeds(getDocs(collection(db, 'trainees')));
    await assertSucceeds(getDocs(collectionGroup(db, 'workouts')));
    await assertSucceeds(getDocs(collection(db, 'templates')));
    await assertSucceeds(getDocs(collection(db, 'coaches')));
    await assertSucceeds(getDocs(collection(db, 'coachNotes')));
  });

  it('strangers, signed-out visitors and unverified emails read nothing', async () => {
    await assertFails(getDoc(doc(as(STRANGER), 'trainees', ALICE)));
    const anonymous = env.unauthenticatedContext().firestore() as unknown as Firestore;
    await assertFails(getDoc(doc(anonymous, 'trainees', ALICE)));
    await assertFails(getDocs(collection(as(MAYA, false), 'trainees')));
  });

  it('a person can check their own coach entry, so the app can tell whether they are a coach', async () => {
    await assertSucceeds(getDoc(doc(as(STRANGER), 'coaches', STRANGER)));
  });

  it('an archived trainee can still read their history', async () => {
    await assertSucceeds(getDocs(collection(as(CAROL), 'trainees', CAROL, 'workouts')));
  });
});

describe('a trainee confirming the open workout', () => {
  it('succeeds for today, with a check and an optional note for each line (ADR-028)', async () => {
    await assertSucceeds(confirm(as(ALICE), ALICE, 'w2', day(0)));
  });

  it('succeeds when nothing was done', async () => {
    await assertSucceeds(confirm(as(ALICE), ALICE, 'w2', day(0), { percent: 0, lines: [{ done: false }] }));
  });

  it('still accepts the feedback from before ADR-028, with its rules', async () => {
    const db = as(ALICE);
    const old = { before028: true };
    await assertFails(confirm(db, ALICE, 'w2', day(0), { percent: 60 }, old));
    await assertFails(confirm(db, ALICE, 'w2', day(0), { note: 'א'.repeat(201) }, old));
    await assertSucceeds(confirm(db, ALICE, 'w2', day(0), { note: 'א'.repeat(200) }, old));
  });

  it('succeeds on the day of the previous workout, when the workout was written that day', async () => {
    await assertSucceeds(confirm(as(ALICE), ALICE, 'w2', LAST));
  });

  it('fails before the previous workout', async () => {
    await assertFails(confirm(as(ALICE), ALICE, 'w2', day(-8)));
  });

  it('fails before the day the workout was written (ADR-016), succeeds on it', async () => {
    await assertFails(confirm(as(DAVE), DAVE, 'd1', day(-5)));
    await assertSucceeds(confirm(as(DAVE), DAVE, 'd1', day(-3)));
  });

  it('fails in the future', async () => {
    await assertFails(confirm(as(ALICE), ALICE, 'w2', day(1)));
  });

  it('before the first workout, fails before the joining day and succeeds on it', async () => {
    await assertFails(confirm(as(ERIN), ERIN, 'e1', day(-6)));
    await assertSucceeds(confirm(as(ERIN), ERIN, 'e1', day(-5)));
  });

  it('fails on an invalid percent, difficulty or list of lines, or extra fields', async () => {
    const db = as(ALICE);
    for (const bad of [
      { percent: 101 },
      { percent: -1 },
      { percent: 50.5 },
      { difficulty: 0 },
      { difficulty: 6 },
      { difficulty: 2.5 },
      { lines: [] },
      { lines: 'הכול' },
      { lines: Array.from({ length: 201 }, () => ({ done: true })) },
      { note: 'גם הערה כללית' }, // one note for the whole workout ended with ADR-028
      { mood: 'great' },
    ]) {
      await assertFails(confirm(db, ALICE, 'w2', day(0), bad));
    }
    await assertSucceeds(confirm(db, ALICE, 'w2', day(0), { percent: 100, lines: [{ done: true, note: 'א'.repeat(200) }] }));
  });

  it('fails when confirmedAt is not the server time', async () => {
    await assertFails(confirm(as(ALICE), ALICE, 'w2', day(0), { confirmedAt: day(0) }));
  });

  it('fails without updating the trainee document in the same batch', async () => {
    const db = as(ALICE);
    await assertFails(
      updateDoc(doc(db, 'trainees', ALICE, 'workouts', 'w2'), {
        status: 'done',
        performedOn: day(0),
        feedback: { percent: 75, difficulty: 3, confirmedAt: serverTimestamp() },
      }),
    );
    await assertFails(updateDoc(doc(db, 'trainees', ALICE), { openWorkoutId: null }));
  });

  it('fails when lastPerformedOn does not match the performed day', async () => {
    await assertFails(confirm(as(ALICE), ALICE, 'w2', day(0), {}, { trainee: { lastPerformedOn: day(-1) } }));
  });

  it('fails when the trainee also edits the text or other fields', async () => {
    const db = as(ALICE);
    await assertFails(confirm(db, ALICE, 'w2', day(0), {}, { workout: { text: 'שיניתי' } }));
    await assertFails(confirm(db, ALICE, 'w2', day(0), {}, { trainee: { name: 'שם אחר' } }));
  });

  it('cannot change the feedback after sending it (ADR-018)', async () => {
    const db = as(ALICE);
    await assertSucceeds(confirm(db, ALICE, 'w2', day(0)));
    await assertFails(
      updateDoc(doc(db, 'trainees', ALICE, 'workouts', 'w2'), {
        feedback: { percent: 100, difficulty: 1, confirmedAt: serverTimestamp() },
      }),
    );
  });

  it('fails on a workout that is already done, or that belongs to someone else', async () => {
    await assertFails(confirm(as(ALICE), ALICE, 'w1', day(0)));
    await assertFails(confirm(as(BOB), ALICE, 'w2', day(0)));
  });

  it('fails for an archived trainee', async () => {
    await assertFails(confirm(as(CAROL), CAROL, 'c1', day(0)));
  });

  it('a trainee cannot create or delete workouts, or write templates', async () => {
    const db = as(BOB);
    await assertFails(planWorkout(db, BOB, 'b9'));
    await assertFails(enterPastWorkout(db, BOB, 'b8', day(-1)));
    await assertFails(deleteDoc(doc(as(ALICE), 'trainees', ALICE, 'workouts', 'w2')));
    await assertFails(setDoc(doc(db, 'templates', 't2'), { name: 'x', text: 'y' }));
  });
});

describe('a coach writing workouts', () => {
  it('plans a workout for a trainee with nothing open', async () => {
    await assertSucceeds(planWorkout(as(MAYA), BOB, 'b1', { templateId: 't1' }));
  });

  it('cannot plan a second workout while one is open (ADR-006)', async () => {
    await assertFails(planWorkout(as(MAYA), ALICE, 'w3'));
  });

  it('cannot plan a workout without recording it on the trainee', async () => {
    await assertFails(
      setDoc(doc(as(MAYA), 'trainees', BOB, 'workouts', 'b1'), {
        kind: 'planned',
        text: 'אימון',
        status: 'open',
        authorUid: `uid-${MAYA}`,
        authorName: 'מאיה',
        writtenOn: day(0),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it('cannot plan an empty or malformed workout, or backdate when it was written', async () => {
    const db = as(MAYA);
    await assertFails(planWorkout(db, BOB, 'b1', { text: '' }));
    await assertFails(planWorkout(db, BOB, 'b1', { status: 'done' }));
    await assertFails(planWorkout(db, BOB, 'b1', { kind: 'past' }));
    await assertFails(planWorkout(db, BOB, 'b1', { extra: true }));
    await assertFails(planWorkout(db, BOB, 'b1', { writtenOn: day(-9) }));
    await assertFails(planWorkout(db, BOB, 'b1', { writtenOn: day(1) }));
  });

  it('accepts a workout that waited for reception for a few days', async () => {
    await assertSucceeds(planWorkout(as(MAYA), BOB, 'b1', { writtenOn: day(-2) }));
  });

  it('cannot write a workout under another coach’s name, or with no author (ADR-022)', async () => {
    const db = as(MAYA);
    await assertFails(planWorkout(db, BOB, 'b1', { authorUid: `uid-${YAEL}` }));
    await assertFails(planWorkout(db, BOB, 'b1', { authorName: '' }));
    await assertFails(enterPastWorkout(db, BOB, 'b1', day(-1), { data: { authorUid: `uid-${YAEL}` } }));
  });

  it('edits another coach’s open workout, but not who wrote it, nor a workout already done', async () => {
    const edit = (id: string, data: object) =>
      updateDoc(doc(as(MAYA), 'trainees', ALICE, 'workouts', id), {
        text: 'תיקון',
        updatedAt: serverTimestamp(),
        ...data,
      });
    await assertSucceeds(edit('w2', {}));
    await assertFails(edit('w2', { authorName: 'מאיה' }));
    await assertFails(edit('w2', { authorUid: `uid-${MAYA}` }));
    await assertFails(edit('w2', { text: '' }));
    await assertFails(edit('w1', {}));
  });

  it('edits and deletes the open workout', async () => {
    const db = as(MAYA);
    await assertSucceeds(
      updateDoc(doc(db, 'trainees', ALICE, 'workouts', 'w2'), { text: 'תיקון', updatedAt: serverTimestamp() }),
    );
    const batch = writeBatch(db);
    batch.delete(doc(db, 'trainees', ALICE, 'workouts', 'w2'));
    batch.update(doc(db, 'trainees', ALICE), { openWorkoutId: null });
    await assertSucceeds(batch.commit());
  });

  it('cannot delete a workout that is done, or leave the trainee pointing at a deleted one', async () => {
    const remove = (email: string, id: string, data: object | null) => {
      const db = as(MAYA);
      const batch = writeBatch(db);
      batch.delete(doc(db, 'trainees', email, 'workouts', id));
      if (data) batch.update(doc(db, 'trainees', email), data);
      return batch.commit();
    };
    await assertFails(remove(ALICE, 'w2', null));
    await assertSucceeds(confirm(as(ALICE), ALICE, 'w2', day(0)));
    await assertFails(remove(ALICE, 'w2', { openWorkoutId: null }));
  });
});

describe('a coach entering a workout that was already done (ADR-017)', () => {
  it('succeeds and moves the trainee’s last performed day forward', async () => {
    await assertSucceeds(enterPastWorkout(as(MAYA), BOB, 'b1', day(-2)));
  });

  it('succeeds while another workout is open, without touching it', async () => {
    await assertSucceeds(enterPastWorkout(as(MAYA), ALICE, 'w9', day(-10), { updateTrainee: false }));
  });

  it('fails if the trainee’s last performed day would end up earlier than it', async () => {
    await assertFails(enterPastWorkout(as(MAYA), ALICE, 'w9', day(-1), { updateTrainee: false }));
    await assertFails(enterPastWorkout(as(MAYA), BOB, 'b1', day(-1), { updateTrainee: false }));
  });

  it('fails in the future, or with feedback attached', async () => {
    const db = as(MAYA);
    await assertFails(enterPastWorkout(db, BOB, 'b1', day(1)));
    await assertFails(
      enterPastWorkout(db, BOB, 'b1', day(-1), {
        data: { feedback: { percent: 100, difficulty: 3, confirmedAt: serverTimestamp() } },
      }),
    );
  });
});

describe('managing coaches (ADR-014)', () => {
  const newCoach = (db: Firestore, email: string, data: object = {}) =>
    setDoc(doc(db, 'coaches', email), { name: 'נועה', email, createdAt: serverTimestamp(), ...data });

  it('a manager adds a coach, who then has access', async () => {
    await assertSucceeds(newCoach(as(MAYA), 'noa@example.com'));
    await assertSucceeds(getDocs(collection(as('noa@example.com'), 'trainees')));
  });

  it('cannot grant manager or protected, or add a malformed entry', async () => {
    const db = as(MAYA);
    await assertFails(newCoach(db, 'noa@example.com', { protected: true }));
    await assertFails(newCoach(db, 'noa@example.com', { manager: true }));
    await assertFails(newCoach(db, 'Noa@example.com', { email: 'Noa@example.com' }));
    await assertFails(newCoach(db, 'noa@example.com', { email: 'other@example.com' }));
  });

  it('a regular coach, trainee or stranger cannot add or remove coaches', async () => {
    await assertFails(newCoach(as(YAEL), 'noa@example.com'));
    await assertFails(deleteDoc(doc(as(YAEL), 'coaches', MAYA)));
    await assertFails(newCoach(as(ALICE), ALICE));
    await assertFails(newCoach(as(STRANGER), STRANGER));
  });

  it('a manager removes a coach, who then loses access', async () => {
    await assertSucceeds(deleteDoc(doc(as(MAYA), 'coaches', YAEL)));
    await assertFails(getDocs(collection(as(YAEL), 'trainees')));
  });

  it('nobody can remove the protected coach, and a manager cannot remove themselves', async () => {
    await assertFails(deleteDoc(doc(as(MAYA), 'coaches', DANIEL)));
    await assertFails(deleteDoc(doc(as(MAYA), 'coaches', MAYA)));
  });

  it('a manager can rename a coach but not change the manager or protected flags', async () => {
    const db = as(MAYA);
    await assertSucceeds(updateDoc(doc(db, 'coaches', YAEL), { name: 'יעל' }));
    await assertFails(updateDoc(doc(db, 'coaches', YAEL), { manager: true }));
    await assertFails(updateDoc(doc(db, 'coaches', YAEL), { protected: true }));
    await assertFails(updateDoc(doc(db, 'coaches', DANIEL), { protected: false }));
  });
});

describe('coach notes (ADR-015)', () => {
  const note = (author: string, data: object = {}) => ({
    traineeEmail: ALICE,
    text: 'הערה',
    authorEmail: author,
    authorName: author,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...data,
  });

  it('a coach writes a note under their own name', async () => {
    await assertSucceeds(setDoc(doc(as(YAEL), 'coachNotes', 'n2'), note(YAEL)));
    await assertFails(setDoc(doc(as(YAEL), 'coachNotes', 'n3'), note(MAYA)));
    await assertFails(setDoc(doc(as(YAEL), 'coachNotes', 'n4'), note(YAEL, { text: 'א'.repeat(2001) })));
  });

  it('the trainee can never read notes about them', async () => {
    const db = as(ALICE);
    await assertFails(getDoc(doc(db, 'coachNotes', 'n1')));
    await assertFails(getDocs(query(collection(db, 'coachNotes'), where('traineeEmail', '==', ALICE))));
    await assertFails(setDoc(doc(db, 'coachNotes', 'n5'), note(ALICE)));
  });

  it('only the author edits a note; any coach can delete it', async () => {
    await assertSucceeds(
      updateDoc(doc(as(MAYA), 'coachNotes', 'n1'), { text: 'עודכן', updatedAt: serverTimestamp() }),
    );
    await assertFails(
      updateDoc(doc(as(YAEL), 'coachNotes', 'n1'), { text: 'שלי', updatedAt: serverTimestamp() }),
    );
    await assertSucceeds(deleteDoc(doc(as(YAEL), 'coachNotes', 'n1')));
  });
});

describe('a coach managing trainees and templates', () => {
  it('adds trainees and manages templates', async () => {
    const db = as(MAYA);
    await assertSucceeds(
      setDoc(doc(db, 'trainees', 'dana@example.com'), {
        name: 'דנה',
        email: 'dana@example.com',
        active: true,
        joinedOn: day(0),
        lastPerformedOn: null,
        openWorkoutId: null,
        createdAt: serverTimestamp(),
      }),
    );
    await assertSucceeds(setDoc(doc(db, 'templates', 't2'), { name: 'סיבולת', text: '4x4' }));
    await assertSucceeds(deleteDoc(doc(db, 'templates', 't1')));
  });

  it('deletes only trainees with no history', async () => {
    const db = as(MAYA);
    await assertSucceeds(deleteDoc(doc(db, 'trainees', BOB)));
    await assertFails(deleteDoc(doc(db, 'trainees', ALICE)));
  });
});
