// Runs the Apps Script that copies the data to a Google Sheet (sheet-copy/Code.gs), as it is,
// against the Firestore emulator, with stand-ins for Google's spreadsheet and trigger services.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, doc, setDoc, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startOfIsraelDay } from '../../src/domain/dates.ts';

const EMULATOR = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080';
const PROJECT = 'demo-climbing-desh';

/** One tab of a pretend spreadsheet: remembers the values written to it. */
class FakeSheet {
  rows: unknown[][] = [];
  formats: Record<string, string> = {};
  getLastRow = () => this.rows.length;
  getMaxRows = () => 1000;
  getMaxColumns = () => 26;
  clearContents = () => void (this.rows = []);
  setColumnWidth = () => {};
  setFrozenRows = () => {};
  setRightToLeft = () => {};
  getRange(row: number, column: number, height = 1, width = 1) {
    const range = {
      setValues: (values: unknown[][]) => {
        // Google refuses a table whose shape differs from the range.
        expect(values).toHaveLength(height);
        values.forEach((v) => expect(v).toHaveLength(width));
        values.forEach((v, i) => (this.rows[row - 1 + i] = v));
        return range;
      },
      setNumberFormat: (format: string) => {
        this.formats[`${row}:${column}`] = format;
        return range;
      },
      setVerticalAlignment: () => range,
      setHorizontalAlignment: () => range,
      setWrap: () => range,
      setFontWeight: () => range,
    };
    return range;
  }
}

/** The script with its Google services, reading from the emulator, two documents at a time. */
function load(query = 'runQuery') {
  const sheets = new Map<string, FakeSheet>();
  const triggers: string[] = [];
  const spreadsheet = {
    getSheetByName: (name: string) => sheets.get(name) ?? null,
    insertSheet: (name: string) => {
      sheets.set(name, new FakeSheet());
      return sheets.get(name);
    },
    setSpreadsheetTimeZone: () => {},
  };
  const builder = {
    timeBased: () => builder,
    everyDays: () => builder,
    atHour: () => builder,
    inTimezone: () => builder,
    create: () => void triggers.push('copyEverything'),
  };
  const services = {
    SpreadsheetApp: { getActiveSpreadsheet: () => spreadsheet },
    ScriptApp: {
      getOAuthToken: () => 'owner',
      getProjectTriggers: () => triggers.map((name) => ({ getHandlerFunction: () => name })),
      deleteTrigger: () => void triggers.pop(),
      newTrigger: () => builder,
    },
    UrlFetchApp: {
      fetch: (url: string, options: { payload: string; headers: Record<string, string> }) => {
        // Apps Script waits for the answer, so the request is made in a separate process.
        const code = `fetch(process.argv[1], { method: 'POST', body: process.argv[2], headers: JSON.parse(process.argv[3]) })
          .then(async (r) => console.log(JSON.stringify([r.status, await r.text()])))`;
        const output = execFileSync(process.execPath, ['-e', code, url, options.payload, JSON.stringify(options.headers)]);
        const [status, text] = JSON.parse(output.toString()) as [number, string];
        return { getResponseCode: () => status, getContentText: () => text };
      },
    },
  };
  const source = readFileSync('sheet-copy/Code.gs', 'utf8')
    .replace("'your-project-id'", `'${PROJECT}'`)
    .replace('https://firestore.googleapis.com', `http://${EMULATOR}`)
    .replace(':runQuery', `:${query}`)
    .replace('PAGE_SIZE = 1000', 'PAGE_SIZE = 2');
  const script = runInContext(`${source}; ({ setup, copyEverything })`, createContext({ ...services, Date })) as {
    setup: () => void;
    copyEverything: () => void;
  };
  return { ...script, sheets, triggers, rows: (tab: string) => sheets.get(tab)!.rows };
}

let env: RulesTestEnvironment;
const day = (key: string) => Timestamp.fromDate(startOfIsraelDay(key));
const seed = (write: (db: Firestore) => Promise<void>) =>
  env.withSecurityRulesDisabled((ctx) => write(ctx.firestore() as unknown as Firestore));

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
afterAll(() => env?.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await seed(async (db) => {
    const at = day('2026-12-01');
    await setDoc(doc(db, 'coaches/maya@x.com'), { name: 'מאיה', email: 'maya@x.com', manager: true, createdAt: at });
    await setDoc(doc(db, 'templates/t1'), { name: 'כוח', text: 'תלייה', createdAt: at, updatedAt: at });
    await setDoc(doc(db, 'coachNotes/n1'), {
      traineeEmail: 'dana@x.com',
      text: 'כאב בכתף',
      authorEmail: 'maya@x.com',
      authorName: 'מאיה',
      createdAt: at,
      updatedAt: at,
    });
    for (const [email, name] of [['dana@x.com', 'דנה'], ['avi@x.com', 'אבי']]) {
      await setDoc(doc(db, 'trainees', email), {
        name,
        email,
        active: email === 'dana@x.com',
        joinedOn: at,
        lastPerformedOn: null,
        openWorkoutId: null,
        createdAt: at,
      });
    }
    const workout = (path: string, data: object) =>
      setDoc(doc(db, path), {
        kind: 'planned',
        status: 'done',
        text: 'אימון',
        authorUid: 'u1',
        authorName: 'מאיה',
        writtenOn: at,
        createdAt: at,
        updatedAt: at,
        ...data,
      });
    await workout('trainees/dana@x.com/workouts/w1', {
      performedOn: day('2026-12-03'),
      templateId: 't1',
      feedback: { percent: 75, difficulty: 4, note: '=HYPERLINK("http://bad")', confirmedAt: at },
    });
    await workout('trainees/dana@x.com/workouts/w2', { performedOn: day('2026-12-05'), kind: 'past' });
    await workout('trainees/dana@x.com/workouts/w3', { status: 'open', text: '3-4' });
    await workout('trainees/avi@x.com/workouts/w4', {
      performedOn: day('2026-12-02'),
      text: 'חימום\n\n4×4 בולדרים\nמתיחות',
      feedback: { percent: 33, difficulty: 3, lines: [{ done: true }, { done: false, note: 'כאבו האצבעות' }, { done: false }], confirmedAt: at },
    });
  });
});

describe('the nightly copy to the sheet', () => {
  it('copies every collection, whatever the number of pages', () => {
    const script = load();
    script.copyEverything();
    expect(script.sheets.get('אימונים')!.rows).toHaveLength(5);
    // By trainee, then the open workout, then the latest first.
    expect(script.rows('אימונים').slice(1).map((r) => [r[0], r[1], r[13]])).toEqual([
      ["'אבי", "'בוצע", "'w4"],
      ["'דנה", "'פתוח", "'w3"],
      ["'דנה", "'בוצע", "'w2"],
      ["'דנה", "'בוצע", "'w1"],
    ]);
    const w1 = script.rows('אימונים')[4];
    expect(w1[2]).toEqual(startOfIsraelDay('2026-12-03'));
    expect(w1.slice(3, 5)).toEqual([75, 4]);
    expect([w1[7], w1[10], w1[11], w1[12]]).toEqual(["'מאיה", "'נכתב מראש", "'כוח", "'dana@x.com"]);
    expect(script.rows('אימונים')[3][10]).toBe("'הוזן אחרי הביצוע");
    // A note and a check for each line (ADR-028): the notes with their lines, and what was not done.
    const w4 = script.rows('אימונים')[1];
    expect([w4[3], w4[4], w4[5], w4[18]]).toEqual([33, 3, "'4×4 בולדרים: כאבו האצבעות", "'4×4 בולדרים\nמתיחות"]);
    expect(script.rows('אימונים')[4][18]).toBe('');
    expect(script.rows('מתאמנים').slice(1).map((r) => r.slice(0, 3))).toEqual([
      ["'אבי", "'avi@x.com", ''],
      ["'דנה", "'dana@x.com", "'כן"],
    ]);
    expect(script.rows('הערות מאמנים')[1].slice(0, 3)).toEqual(["'דנה", "'כאב בכתף", "'מאיה"]);
    expect(script.rows('מאמנים')[1].slice(0, 4)).toEqual(["'מאיה", "'maya@x.com", "'כן", '']);
    expect(script.rows('תבניות')).toHaveLength(2);
    expect(script.rows('מידע').slice(-5)).toEqual([
      ['אימונים', 4],
      ['מתאמנים', 2],
      ['תבניות', 1],
      ['הערות מאמנים', 1],
      ['מאמנים', 1],
    ]);
  });

  it('never lets what people wrote become a formula or a date', () => {
    const script = load();
    script.copyEverything();
    const texts = script.rows('אימונים').slice(1).flat();
    expect(texts).toContain('\'=HYPERLINK("http://bad")');
    expect(texts).toContain("'3-4");
  });

  it('replaces the previous copy, and schedules one nightly run however often it is set up', async () => {
    const script = load();
    script.setup();
    await seed((db) => setDoc(doc(db, 'templates/t1'), { name: 'כוח חדש', text: 'תלייה' }));
    script.setup();
    expect(script.rows('תבניות')).toHaveLength(2);
    expect(script.rows('תבניות')[1][0]).toBe("'כוח חדש");
    expect(script.triggers).toHaveLength(1);
  });

  it('keeps the last good copy when most of the data has vanished', () => {
    const script = load();
    script.copyEverything();
    const workouts = script.sheets.get('אימונים')!;
    while (workouts.rows.length < 12) workouts.rows.push(['ישן']);
    const before = structuredClone(workouts.rows);
    expect(() => script.copyEverything()).toThrow('היו 11 שורות ועכשיו יש רק 4');
    expect(workouts.rows).toEqual(before);
  });

  it('says what went wrong, and writes nothing, when the data cannot be read', () => {
    const script = load('wrong-address');
    expect(() => script.copyEverything()).toThrow(/קריאת coaches נכשלה \(4\d\d\)/);
    expect(script.sheets.size).toBe(0);
  });
});
