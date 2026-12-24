/**
 * Copies everything in the training app to this Google Sheet, every night (docs/DECISIONS.md, ADR-002).
 * The sheet is only for reading: changing it changes nothing in the app.
 *
 * This runs in Google Apps Script, inside the sheet, under the project's own Google account.
 * Installing it: README.md. Tests: tests/sheet-copy (npm run test:emulator).
 */

const PROJECT = 'your-project-id';
const API = 'https://firestore.googleapis.com/v1';
const PAGE_SIZE = 1000;
const INFO_TAB = 'מידע';

/** Run once, by hand: makes the first copy and schedules the nightly one. Safe to run again. */
function setup() {
  copyEverything();
  ScriptApp.getProjectTriggers()
    .filter((trigger) => trigger.getHandlerFunction() === 'copyEverything')
    .forEach((trigger) => ScriptApp.deleteTrigger(trigger));
  ScriptApp.newTrigger('copyEverything').timeBased().everyDays(1).atHour(3).inTimezone('Asia/Jerusalem').create();
}

/** The nightly copy. Reads everything first: if anything fails, yesterday's copy stays as it was. */
function copyEverything() {
  const data = {
    coaches: readAll('coaches'),
    trainees: readAll('trainees'),
    templates: readAll('templates'),
    notes: readAll('coachNotes'),
    workouts: readAll('workouts', true),
  };
  const tabs = tabsFrom(data);
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  refuseIfDataVanished(spreadsheet, tabs);
  spreadsheet.setSpreadsheetTimeZone('Asia/Jerusalem');
  tabs.forEach((tab) => writeTab(spreadsheet, tab));
  writeInfo(spreadsheet, tabs);
}

// ------------------------------------------------------------------ reading

/** Every document of a collection, or of all the collections with this name, page by page. */
function readAll(collection, everywhere) {
  const parent = `projects/${PROJECT}/databases/(default)/documents`;
  const found = [];
  let last = null;
  for (;;) {
    const structuredQuery = {
      from: [{ collectionId: collection, allDescendants: everywhere === true }],
      orderBy: [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }],
      limit: PAGE_SIZE,
    };
    if (last) structuredQuery.startAt = { values: [{ referenceValue: last }], before: false };
    const response = UrlFetchApp.fetch(`${API}/${parent}:runQuery`, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({ structuredQuery }),
      headers: {
        Authorization: `Bearer ${ScriptApp.getOAuthToken()}`,
        'x-goog-user-project': PROJECT,
      },
      muteHttpExceptions: true,
    });
    if (response.getResponseCode() !== 200) {
      throw new Error(`קריאת ${collection} נכשלה (${response.getResponseCode()}): ${response.getContentText().slice(0, 500)}`);
    }
    const page = JSON.parse(response.getContentText()).filter((row) => row.document);
    page.forEach((row) => found.push(plain(row.document)));
    if (page.length < PAGE_SIZE) return found;
    last = page[page.length - 1].document.name;
  }
}

/** A Firestore document as a plain object, with its id and the trainee it belongs to, if any. */
function plain(document) {
  const path = document.name.split('/documents/')[1].split('/');
  const fields = {};
  Object.keys(document.fields || {}).forEach((key) => {
    fields[key] = value(document.fields[key]);
  });
  return Object.assign(fields, { id: path[path.length - 1], parentId: path.length > 2 ? path[1] : '' });
}

function value(field) {
  if ('timestampValue' in field) return new Date(field.timestampValue);
  if ('integerValue' in field) return Number(field.integerValue);
  if ('mapValue' in field) {
    const inner = field.mapValue.fields || {};
    return Object.keys(inner).reduce((all, key) => Object.assign(all, { [key]: value(inner[key]) }), {});
  }
  if ('nullValue' in field) return null;
  if ('arrayValue' in field) return (field.arrayValue.values || []).map(value);
  return Object.values(field)[0]; // strings, booleans and other numbers are as they are
}

// ------------------------------------------------------------------- tables

const DAY = 'd.M.yyyy';
const MOMENT = 'd.M.yyyy HH:mm';

/**
 * The sheet's tabs: for each, its columns as [title, width, date format or null] and its rows.
 * The last columns hold the ids, so the data could be put back into the app from here.
 */
function tabsFrom(data) {
  const traineeNames = byId(data.trainees, 'name');
  const templateNames = byId(data.templates, 'name');
  const yes = (flag) => (flag ? 'כן' : '');
  const byName = (a, b) => String(a.name).localeCompare(String(b.name), 'he');
  const time = (date) => (date ? date.getTime() : Infinity); // an open workout has no date yet: first
  const nameOf = (w) => traineeNames[w.parentId] || w.parentId;

  return [
    {
      name: 'אימונים',
      columns: [
        ['מתאמן', 110], ['מצב', 70], ['תאריך ביצוע', 100, DAY], ['אחוז ביצוע', 80], ['קושי', 60],
        ['הערות המתאמן', 260], ['האימון', 380], ['מאת', 90], ['נכתב ביום', 100, DAY], ['הפידבק נשלח', 130, MOMENT],
        ['סוג', 130], ['תבנית', 120], ['מייל המתאמן', 200], ['מזהה אימון', 180], ['מזהה מאמן', 180], ['מזהה תבנית', 180],
        ['נוצר', 130, MOMENT], ['עודכן', 130, MOMENT], ['לא בוצע', 220],
      ],
      rows: data.workouts
        .sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'he') || time(b.performedOn) - time(a.performedOn) || 0)
        .map((w) => {
          const feedback = w.feedback || {};
          // Since ADR-028, a check and a note for each line of the text, in order.
          const parts = String(w.text || '').split('\n').map((line) => line.trim()).filter((line) => line !== '');
          const lines = feedback.lines || [];
          const notes = lines.map((line, i) => (line.note ? `${parts[i]}: ${line.note}` : '')).filter(Boolean).join('\n');
          const skipped = lines.map((line, i) => (line.done ? '' : parts[i])).filter(Boolean).join('\n');
          return [
            nameOf(w), w.status === 'open' ? 'פתוח' : 'בוצע', w.performedOn, feedback.percent, feedback.difficulty,
            feedback.note || notes, w.text, w.authorName, w.writtenOn, feedback.confirmedAt,
            w.kind === 'past' ? 'הוזן אחרי הביצוע' : 'נכתב מראש', templateNames[w.templateId], w.parentId, w.id, w.authorUid, w.templateId,
            w.createdAt, w.updatedAt, skipped,
          ];
        }),
    },
    {
      name: 'מתאמנים',
      columns: [
        ['שם', 130], ['מייל', 220], ['פעיל', 60], ['הצטרפות', 100, DAY], ['אימון אחרון', 100, DAY], ['אימון פתוח (מזהה)', 180],
        ['נוצר', 130, MOMENT],
      ],
      rows: data.trainees
        .sort(byName)
        .map((t) => [t.name, t.id, yes(t.active), t.joinedOn, t.lastPerformedOn, t.openWorkoutId, t.createdAt]),
    },
    {
      name: 'תבניות',
      columns: [['שם', 160], ['טקסט', 480], ['מזהה', 180], ['נוצר', 130, MOMENT], ['עודכן', 130, MOMENT]],
      rows: data.templates.sort(byName).map((t) => [t.name, t.text, t.id, t.createdAt, t.updatedAt]),
    },
    {
      name: 'הערות מאמנים',
      columns: [
        ['על', 110], ['ההערה', 480], ['מאת', 90], ['נכתבה', 130, MOMENT], ['עודכנה', 130, MOMENT], ['מייל המתאמן', 200],
        ['מייל המאמן', 200], ['מזהה', 180],
      ],
      rows: data.notes
        .sort((a, b) => time(b.createdAt) - time(a.createdAt) || 0)
        .map((n) => [
          traineeNames[n.traineeEmail] || n.traineeEmail, n.text, n.authorName, n.createdAt, n.updatedAt, n.traineeEmail,
          n.authorEmail, n.id,
        ]),
    },
    {
      name: 'מאמנים',
      columns: [['שם', 130], ['מייל', 220], ['ניהול', 60], ['קבוע', 60], ['נוצר', 130, MOMENT]],
      rows: data.coaches.sort(byName).map((c) => [c.name, c.id, yes(c.manager), yes(c.protected), c.createdAt]),
    },
  ];
}

function byId(items, field) {
  return items.reduce((all, item) => Object.assign(all, { [item.id]: item[field] }), {});
}

// ------------------------------------------------------------------ writing

/**
 * A copy is worth nothing if it repeats a disaster. When a tab would lose more than half of its
 * rows, nothing is written, and the last good copy stays. To accept the loss, empty that tab by hand.
 */
function refuseIfDataVanished(spreadsheet, tabs) {
  tabs.forEach(({ name, rows }) => {
    const sheet = spreadsheet.getSheetByName(name);
    const before = sheet ? Math.max(0, sheet.getLastRow() - 1) : 0;
    if (before >= 10 && rows.length < before / 2) {
      throw new Error(`בלשונית ״${name}״ היו ${before} שורות ועכשיו יש רק ${rows.length}. ההעתקה נעצרה, והעותק הקודם נשאר.`);
    }
  });
}

/** Text goes in with a leading apostrophe, so that "=..." is never a formula and "3-4" never a date. */
function cell(content) {
  if (content === undefined || content === null) return '';
  return typeof content === 'string' && content !== '' ? `'${content}` : content;
}

function writeTab(spreadsheet, { name, columns, rows }) {
  const sheet = spreadsheet.getSheetByName(name) || spreadsheet.insertSheet(name);
  const table = [columns.map(([title]) => title)].concat(rows.map((row) => row.map(cell)));
  if (sheet.getMaxRows() < table.length) sheet.insertRowsAfter(sheet.getMaxRows(), table.length - sheet.getMaxRows());
  if (sheet.getMaxColumns() < columns.length) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), columns.length - sheet.getMaxColumns());
  }
  sheet.clearContents();
  sheet.getRange(1, 1, table.length, columns.length).setValues(table).setVerticalAlignment('top').setWrap(true);
  sheet.getRange(1, 1, 1, columns.length).setFontWeight('bold');
  columns.forEach(([, width, format], i) => {
    sheet.setColumnWidth(i + 1, width);
    if (format && rows.length > 0) sheet.getRange(2, i + 1, rows.length, 1).setNumberFormat(format);
  });
  sheet.setFrozenRows(1);
  sheet.setRightToLeft(true);
}

/** The first tab: when the copy was made, and what this sheet is. */
function writeInfo(spreadsheet, tabs) {
  const sheet = spreadsheet.getSheetByName(INFO_TAB) || spreadsheet.insertSheet(INFO_TAB, 0);
  const lines = [
    ['עודכן לאחרונה', new Date()],
    ['מה זה', 'עותק של כל מה שיש באפליקציית האימונים. הוא מתעדכן לבד כל לילה, בערך ב-3:00.'],
    ['רק לצפייה', 'שינוי כאן לא משנה כלום באפליקציה, וההעתקה הבאה מוחקת אותו.'],
    ['לא לשתף עם מתאמנים', 'יש כאן הערות מאמנים ומיילים של כולם.'],
    ['אם התאריך למעלה ישן', 'ההעתקה נעצרה. האפליקציה עצמה ממשיכה לעבוד כרגיל.'],
  ].concat(tabs.map(({ name, rows }) => [name, rows.length]));
  sheet.clearContents();
  sheet.getRange(1, 1, lines.length, 2).setValues(lines).setVerticalAlignment('top').setWrap(true);
  sheet.getRange(1, 1, lines.length, 1).setFontWeight('bold');
  sheet.getRange(1, 2).setNumberFormat(MOMENT).setHorizontalAlignment('right');
  sheet.setColumnWidth(1, 180);
  sheet.setColumnWidth(2, 460);
  sheet.setRightToLeft(true);
}
