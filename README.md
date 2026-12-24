# Climbing Desh

A training app for a climbing group. Coaches write each trainee's next workout from their phone in
the few minutes before practice, and trainees report how it went.

I built it as a volunteer project for a climbing coach and their group. There is no budget and
nobody to look after a server, so the main engineering goal was an app that runs for years with
almost no upkeep. The interface is in Hebrew and reads right to left.

![The trainee list on a computer, in the light theme](docs/screenshots/computer-light.jpg)

Everything in these pictures is invented demo data. The running app is private to the group, and this
repository is a copy of its code without their details.

## What it does

<p>
  <img src="docs/screenshots/list.jpg" alt="Trainees who need a new workout come first" width="32%" />
  <img src="docs/screenshots/write.jpg" alt="Writing a workout, with the last feedback and a private note above the box" width="32%" />
  <img src="docs/screenshots/trainee.jpg" alt="A trainee's timeline, ending at the open workout" width="32%" />
</p>

**Coaches** see who needs a new workout first, write one after another with "save and go to the next",
skip back and forth between them, start from templates or the previous workout, keep private notes about injuries and goals, and follow
the group in a statistics page.

<p>
  <img src="docs/screenshots/athlete-dark.jpg" alt="The trainee's page in the dark theme" width="32%" />
  <img src="docs/screenshots/confirm.jpg" alt="Checking each exercise and leaving a note on one" width="32%" />
  <img src="docs/screenshots/statistics-dark.jpg" alt="Workouts and completion per week" width="32%" />
</p>

**Trainees** have a single page: everything they did, hanging on a rope that leads down to the next
workout. Reporting is one page: a check for each exercise, a note on any of them, and how hard it was.

More pictures: [dark theme on a computer](docs/screenshots/computer-dark.jpg),
[private notes](docs/screenshots/notes.jpg), [side menu](docs/screenshots/menu.jpg),
[trainee's page, light](docs/screenshots/athlete.jpg).

## How it is built

| Part | Choice |
|---|---|
| Site | React 19, TypeScript, Vite, one plain CSS file, no component library |
| Data, sign-in, hosting | Firestore, Google sign-in and Firebase Hosting, on the free plan |
| Permissions | Firestore security rules. There is no server code at all |
| Backup | A Google Apps Script that copies everything to a Google Sheet every night |
| Tests | Vitest for the logic, and the Firestore emulator for the rules, the data layer and the backup |

## Things worth a look

- **The security rules do the server's work** ([firestore.rules](firestore.rules)). They check who
  wrote a workout, that a trainee has only one open at a time, which days can be reported, and that
  feedback is final, using the state of two documents after the same batch. 47 tests cover them.
- **Private means private.** Coaches' notes live outside the trainees' data, so no rule about trainees
  can expose them by mistake.
- **It works at the wall, with no reception.** A small service worker ([src/sw.js](src/sw.js)) opens
  the app offline, writes wait in a queue, and unsaved text stays on the phone as a draft. When the
  server refuses something later, the person is told.
- **Dates that mean the same day to everyone** ([src/domain/dates.ts](src/domain/dates.ts)). Days
  are counted in Israel time on every device, including when the clocks change.
- **The rope timeline** ([src/ui/useRope.ts](src/ui/useRope.ts)). Hand-written scroll motion that
  changes only transforms and opacity, and stays still for people who prefer less motion.
- **A backup that does not copy a disaster** ([sheet-copy/Code.gs](sheet-copy/Code.gs)). It refuses to
  overwrite the last good copy if more than half of the data has vanished. Its tests run the real
  script against the emulator.

The reasons behind these choices are in [docs/DECISIONS.md](docs/DECISIONS.md), and each screen is
described in [docs/SCREENS.md](docs/SCREENS.md).

## Running it

You need Node 24 and Java 21 or later. No Firebase account is needed: development talks only to local
emulators, with demo data.

```
npm install
npm run emulators     # terminal 1
npm run seed          # terminal 2: demo coaches, trainees and workouts
npm run dev           # then open http://localhost:5173 and pick a demo account
```

Tests (stop `npm run emulators` before the second one, because both use port 8080):

```
npm test                # 51 tests of the logic
npm run test:emulator   # 68 tests: rules, data layer, nightly backup
```

## Deploying your own

1. Create a Firebase project on the free plan, with Firestore, Google sign-in and Hosting.
2. Put its details in `src/firebaseConfig.ts`, `.firebaserc` and `sheet-copy/Code.gs`, in place of
   `your-project-id`.
3. Run `npx firebase login`, and then `npm run deploy`.
4. In the Firebase console, add the first coach by hand: a document in `coaches` whose id is their
   email in lower case, with `name`, `email`, `createdAt` (a timestamp) and `manager: true`.
5. For the backup, paste the two files in `sheet-copy/` into the Apps Script editor of a new Google
   Sheet, under an account that owns the project, and run `setup` once.

Adding a payment method is never needed.
