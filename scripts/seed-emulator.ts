// Fills the local Firestore emulator with demo data for building the UI, then reads it back
// through the data layer, signed in as a coach and as a trainee, with the real rules.
//
// Usage: start the emulators (`npm run emulators`), then in another terminal: `npm run seed`.
// Sign in on the Auth emulator's page with one of the demo emails below.
// This wipes the emulator's data. It only ever talks to the local emulator.

import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, doc, setDoc, type Firestore } from 'firebase/firestore';
import { addDays, israelDayKey, startOfIsraelDay, type DayKey } from '../src/domain/dates.ts';
import { workoutQueue } from '../src/domain/coach.ts';
import { percentDone, workoutLines } from '../src/domain/feedback.ts';
import { resolveRole } from '../src/data/roles.ts';
import { listTrainees } from '../src/data/trainees.ts';
import { getOpenWorkout, getTimeline, listPerformedSince } from '../src/data/workouts.ts';
import { listTemplates } from '../src/data/templates.ts';
import { listCoaches } from '../src/data/coaches.ts';
import { listCoachNotes } from '../src/data/coachNotes.ts';

const PROJECT_ID = 'demo-climbing-desh';
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080').split(':');

const COACHES = [
  { email: 'maya@example.com', name: 'מאיה', manager: true },
  { email: 'daniel@example.com', name: 'דניאל', manager: true, protected: true },
  { email: 'yael@example.com', name: 'יעל' },
];

const WORKOUT_TEXTS = [
  'חימום: 10 דק׳ טיפוס קל\nתלייה על 20 מ״מ: 6 × 10 שניות, מנוחה 2 דק׳\n3 בולדרים בדרגה V4 ומעלה\nמתיחות',
  'חימום: 15 דק׳\n4×4 בולדרים ברמה בינונית\nליבה: 3 סטים של פלאנק 45 שניות',
  'טכניקה: 5 מסלולים קלים עם דגש על רגליים שקטות\nקריאת מסלול לפני כל ניסיון\nסיום: 10 דק׳ מוביליטי לכתפיים',
  'סיבולת: 3 סבבים של 2 מסלולים ברצף\nמנוחה 5 דק׳ בין סבבים\nתלייה פסיבית 3 × 30 שניות',
  'פרויקט: 4 ניסיונות על הבולדר שבחרת\nבין ניסיונות: 3 דק׳ מנוחה\nסיום: מתיחות אמות',
  'כוח: משיכות 5 × 5\nלוק-אוף 3 × 10 שניות בכל זווית\nקמפוס קל, 3 סטים',
];

const TEMPLATES = [
  { id: 'tpl-fingers', name: 'כוח אצבעות', text: WORKOUT_TEXTS[0] },
  { id: 'tpl-4x4', name: '4×4', text: WORKOUT_TEXTS[1] },
  { id: 'tpl-technique', name: 'טכניקה', text: WORKOUT_TEXTS[2] },
  { id: 'tpl-endurance', name: 'סיבולת', text: WORKOUT_TEXTS[3] },
];

// Notes on single lines of a workout (ADR-028). Most lines have none.
const NOTES = ['היה מעולה', 'האצבעות כאבו בסוף', 'לא הספקתי את כולם', 'משעמם קצת, אשמח לגיוון', 'קשה מדי בשבילי עדיין', 'הרגשתי חזק היום'];

interface TraineePlan {
  email: string;
  name: string;
  active?: boolean;
  /** How many planned workouts were done, and how many days ago the latest one was. */
  done?: { count: number; latest: number; every?: number };
  /** Days ago of workouts a coach entered after the fact (ADR-017). */
  past?: number[];
  /** Days ago the open workout was written. */
  openWrittenDaysAgo?: number;
  joinedDaysAgo?: number;
}

const TRAINEES: TraineePlan[] = [
  { email: 'alon@example.com', name: 'אלון', done: { count: 8, latest: 2 } },
  { email: 'bar@example.com', name: 'בר', done: { count: 6, latest: 4 }, openWrittenDaysAgo: 2 },
  { email: 'gal@example.com', name: 'גל', done: { count: 5, latest: 14 }, openWrittenDaysAgo: 12 },
  { email: 'dana@example.com', name: 'דנה', done: { count: 6, latest: 3 }, past: [9] },
  { email: 'hadar@example.com', name: 'הדר', done: { count: 3, latest: 5 }, openWrittenDaysAgo: 0 },
  { email: 'vered@example.com', name: 'ורד', active: false, done: { count: 4, latest: 40 } },
  { email: 'ziv@example.com', name: 'זיו', joinedDaysAgo: 1, openWrittenDaysAgo: 0 },
  { email: 'chen@example.com', name: 'חן', done: { count: 6, latest: 1 } },
  { email: 'tal@example.com', name: 'טל', done: { count: 2, latest: 9 }, openWrittenDaysAgo: 5 },
  { email: 'yuval@example.com', name: 'יובל', joinedDaysAgo: 0 },
];

const COACH_NOTES = [
  { traineeEmail: 'gal@example.com', author: COACHES[0], daysAgo: 13, text: 'כאב בכתף שמאל. להוריד עומס מתלייה לשבועיים.' },
  { traineeEmail: 'gal@example.com', author: COACHES[2], daysAgo: 4, text: 'לא הגיע שבוע וחצי. כדאי לדבר איתו.' },
  { traineeEmail: 'alon@example.com', author: COACHES[0], daysAgo: 20, text: 'מטרה לעונה: בולדר V6 עד הפסח.' },
];

// A small deterministic random generator, so every seed looks the same.
let state = 42;
function random(): number {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)];

// Maya writes most of the workouts; the other coaches write some. Picked by its own counter, so
// the rest of the demo data does not move.
let written = 0;
const author = () => {
  const coach = COACHES[[0, 0, 2, 0, 1][written++ % 5]];
  return { authorUid: `uid-${coach.email}`, authorName: coach.name };
};

const now = new Date();
const today = israelDayKey(now);
const dayStart = (daysAgo: number) => startOfIsraelDay(addDays(today, -daysAgo));
const at = (daysAgo: number, hours: number) => {
  const instant = new Date(dayStart(daysAgo).getTime() + hours * 3_600_000);
  return Timestamp.fromDate(instant < now ? instant : new Date(now.getTime() - 60_000));
};
const ts = (date: Date) => Timestamp.fromDate(date);

async function seed(db: Firestore): Promise<number> {
  let workouts = 0;
  for (const c of COACHES) {
    await setDoc(doc(db, 'coaches', c.email), { ...c, createdAt: at(60, 9) });
  }
  for (const t of TEMPLATES) {
    await setDoc(doc(db, 'templates', t.id), { name: t.name, text: t.text, createdAt: at(50, 9), updatedAt: at(50, 9) });
  }
  for (const [i, n] of COACH_NOTES.entries()) {
    await setDoc(doc(db, 'coachNotes', `note-${i + 1}`), {
      traineeEmail: n.traineeEmail,
      text: n.text,
      authorEmail: n.author.email,
      authorName: n.author.name,
      createdAt: at(n.daysAgo, 20),
      updatedAt: at(n.daysAgo, 20),
    });
  }

  for (const t of TRAINEES) {
    const performedDaysAgo: number[] = [];
    const workoutDocs: { id: string; data: Record<string, unknown> }[] = [];

    if (t.done) {
      const every = t.done.every ?? 6;
      for (let k = t.done.count - 1; k >= 0; k--) {
        const daysAgo = t.done.latest + k * every;
        const writtenDaysAgo = daysAgo + 1 + Math.floor(random() * 3);
        const template = random() < 0.5 ? pick(TEMPLATES) : null;
        const text = template ? template.text : pick(WORKOUT_TEXTS);
        const lines = workoutLines(text).map(() => {
          const done = random() < 0.82;
          return random() < 0.22 ? { done, note: pick(NOTES) } : { done };
        });
        performedDaysAgo.push(daysAgo);
        workoutDocs.push({
          id: `w-${daysAgo}`,
          data: {
            kind: 'planned',
            text,
            status: 'done',
            ...(template ? { templateId: template.id } : {}),
            ...author(),
            writtenOn: ts(dayStart(writtenDaysAgo)),
            performedOn: ts(dayStart(daysAgo)),
            feedback: {
              percent: percentDone(lines),
              difficulty: 2 + Math.floor(random() * 4),
              lines,
              confirmedAt: at(daysAgo, 20),
            },
            createdAt: at(writtenDaysAgo, 18),
            updatedAt: at(writtenDaysAgo, 18),
          },
        });
      }
    }
    for (const daysAgo of t.past ?? []) {
      performedDaysAgo.push(daysAgo);
      workoutDocs.push({
        id: `p-${daysAgo}`,
        data: {
          kind: 'past',
          text: pick(WORKOUT_TEXTS),
          status: 'done',
          ...author(),
          writtenOn: ts(dayStart(daysAgo - 1)),
          performedOn: ts(dayStart(daysAgo)),
          createdAt: at(daysAgo - 1, 10),
          updatedAt: at(daysAgo - 1, 10),
        },
      });
    }
    let openWorkoutId: string | null = null;
    if (t.openWrittenDaysAgo !== undefined) {
      openWorkoutId = `open-${t.openWrittenDaysAgo}`;
      workoutDocs.push({
        id: openWorkoutId,
        data: {
          kind: 'planned',
          text: pick(WORKOUT_TEXTS),
          status: 'open',
          ...author(),
          writtenOn: ts(dayStart(t.openWrittenDaysAgo)),
          createdAt: at(t.openWrittenDaysAgo, 9),
          updatedAt: at(t.openWrittenDaysAgo, 9),
        },
      });
    }

    const latest = performedDaysAgo.length ? Math.min(...performedDaysAgo) : null;
    const earliest = performedDaysAgo.length ? Math.max(...performedDaysAgo) : null;
    const joinedDaysAgo = t.joinedDaysAgo ?? (earliest ?? 0) + 5;
    await setDoc(doc(db, 'trainees', t.email), {
      name: t.name,
      email: t.email,
      active: t.active ?? true,
      joinedOn: ts(dayStart(joinedDaysAgo)),
      lastPerformedOn: latest === null ? null : ts(dayStart(latest)),
      openWorkoutId,
      createdAt: at(joinedDaysAgo, 12),
    });
    for (const w of workoutDocs) {
      await setDoc(doc(db, 'trainees', t.email, 'workouts', w.id), w.data);
      workouts++;
    }
  }
  return workouts;
}

/** Reads the data back through the app's data layer, with the real rules. Throws on any mismatch. */
async function check(coachDb: Firestore, traineeDb: Firestore, traineeEmail: string): Promise<string[]> {
  const lines: string[] = [];
  const coachRole = await resolveRole(coachDb, COACHES[0].email);
  if (coachRole.kind !== 'coach' || !coachRole.coach.manager) throw new Error('maya is not a manager');

  const trainees = await listTrainees(coachDb);
  if (trainees.length !== TRAINEES.length) throw new Error(`expected ${TRAINEES.length} trainees, got ${trainees.length}`);
  const queue = workoutQueue(trainees).map((t) => t.email);
  lines.push(`trainees: ${trainees.length}, waiting for a new workout: ${queue.join(', ')}`);

  let timelineTotal = 0;
  for (const t of trainees) timelineTotal += (await getTimeline(coachDb, t.email, { pageSize: 50 })).done.length;
  const recent = await listPerformedSince(coachDb, addDays(today, -84) as DayKey);
  lines.push(`performed workouts: ${timelineTotal} in timelines, ${recent.length} in the last 12 weeks`);

  lines.push(`templates: ${(await listTemplates(coachDb)).length}, coaches: ${(await listCoaches(coachDb)).length}`);
  lines.push(`coach notes about gal: ${(await listCoachNotes(coachDb, 'gal@example.com')).length}`);

  const traineeRole = await resolveRole(traineeDb, traineeEmail);
  if (traineeRole.kind !== 'trainee') throw new Error(`${traineeEmail} is not a trainee`);
  const own = await getTimeline(traineeDb, traineeEmail);
  const open = await getOpenWorkout(traineeDb, traineeRole.trainee);
  lines.push(`as ${traineeEmail}: ${own.done.length} done, open workout: ${open ? 'yes' : 'no'}`);
  return lines;
}

const env = await initializeTestEnvironment({
  projectId: PROJECT_ID,
  firestore: { host, port: Number(port) },
});
try {
  await env.clearFirestore();
  let workouts = 0;
  await env.withSecurityRulesDisabled(async (ctx) => {
    workouts = await seed(ctx.firestore() as unknown as Firestore);
  });
  console.log(`Seeded ${COACHES.length} coaches, ${TRAINEES.length} trainees, ${workouts} workouts.`);

  const signIn = (email: string) =>
    env.authenticatedContext(`uid-${email}`, { email, email_verified: true }).firestore() as unknown as Firestore;
  const lines = await check(signIn(COACHES[0].email), signIn('bar@example.com'), 'bar@example.com');
  console.log(['Read back through the data layer with the real rules:', ...lines.map((l) => `  ${l}`)].join('\n'));
  console.log(`Sign in with: ${COACHES.map((c) => c.email).join(', ')} (coaches), bar@example.com (trainee).`);
} finally {
  await env.cleanup();
}
