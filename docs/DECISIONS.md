# Decisions

Short records of the choices that shaped the project, and why. Comments in the code refer to them by
number. Some numbers are missing because those decisions concerned the project and not the code.

## Platform

- **ADR-001, Firebase on the free plan, with no server code.** The project has no budget and nobody to
  look after a server. Hosting, Google sign-in and Firestore cover everything, and a free-plan project
  can stop for a day but can never produce a bill. A spreadsheet as the main database was rejected
  (1 to 3 seconds per action), as were services that pause idle projects or charge per user.
- **ADR-002, a nightly copy to a Google Sheet.** If the app ever breaks, the coach can still open a
  sheet and read everything. The script reads all the data before it writes, and refuses to overwrite
  a good copy when more than half of a tab has vanished.
- **ADR-010, React, Vite and TypeScript,** with every tool pinned inside the project.
- **ADR-019, imports carry their `.ts` extension,** so that scripts run in plain Node with no extra tool.

## Data and permissions

- **ADR-012, the email is the id.** A coach can add someone who has never signed in. Addresses are
  compared in lower case.
- **ADR-006, one open workout per trainee.** The trainee's document and the workout change together in
  one batch, and the rules check both sides of it.
- **ADR-028, feedback for each line,** replacing ADR-004 (one percent, a difficulty and one note for the
  whole workout). After the first weeks, the coach asked to know what was done exercise by exercise.
  Each line of the workout now gets a check and an optional note of up to 200 characters, then one
  overall difficulty. The percent is worked out from the checks. Workouts confirmed before the change
  keep their old shape, and the rules still accept it from a phone that has the previous version open.
- **ADR-008 and ADR-016, which day a workout was done.** Not before the previous one, not before it was
  written, and not in the future. Days are counted in Israel time, on every device. The server checks
  this too.
- **ADR-017, workouts entered afterwards** count as done, but stay out of the averages, because they
  have no feedback.
- **ADR-018, feedback is final** once it is sent.
- **ADR-014, managers add and remove coaches.** The manager flag can be set only from the Firebase
  console. A protected coach can never be removed, so somebody always has access.
- **ADR-015, private notes live outside the trainees' data,** in their own top-level collection. No
  rule that lets trainees read their own data can reach them, even by mistake.
- **ADR-022, every workout carries the coach who wrote it,** as an account id and a name. The email is
  left out, because trainees can read their own workouts.
- **ADR-026, what a full review changed.** Only an open workout can be deleted, so a screen that is
  behind cannot erase a confirmed one. A workout written with no reception is accepted for a week.
  Unsaved text and refused saves are always shown.
- **ADR-027, a coach can also be a trainee,** because some of them train with each other. They open on
  the coaches' side and switch to their own trainee page from the menu. The rules did not change.

## Interface

- **ADR-013, loading a template never replaces text.** It is added after what is already written.
- **ADR-020 and ADR-021, one plain CSS file with variables,** in a light and a dark theme whose colors
  come from the background pictures. No component library to keep up to date.
- **ADR-023, the timeline is our own code.** The library that was considered had not been updated
  since 2023. It moves only transforms and opacity, and respects "reduce motion".
- **ADR-029, moving freely while writing in a row.** Back and next buttons go round everyone waiting
  for a workout without saving, so the coach can skip whoever did not come that day.
- **ADR-024, saving does not wait for the server.** The coach moves on at once. The text stays on the
  device as a draft until the server has it, and a refused save is reported wherever they are by then.

## Data model

| Document | Main fields |
|---|---|
| `coaches/{email}` | `name`, `manager`, `protected` |
| `trainees/{email}` | `name`, `active`, `joinedOn`, `lastPerformedOn`, `openWorkoutId` |
| `trainees/{email}/workouts/{id}` | `kind`, `text`, `status`, `authorUid`, `authorName`, `writtenOn`, `performedOn`, `feedback` |
| `templates/{id}` | `name`, `text` |
| `coachNotes/{id}` | `traineeEmail`, `text`, `authorEmail`, `authorName` |

The exact types are in `src/domain/types.ts`, and the limits are enforced in `firestore.rules`.
