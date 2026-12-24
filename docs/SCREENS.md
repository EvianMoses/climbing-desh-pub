# Screens

What each screen does. The codes are used in comments in the source.

## Shared

- **P1, sign-in.** One "Sign in with Google" button. No passwords and no registration. The role comes
  from the email: listed as a coach, listed as a trainee, or neither.
- **P2, email not registered.** Shows the exact address of the account, with a copy button, so a typo
  in the coach's list is easy to spot.

## Trainees

- **T1, my workouts.** One page, one scroll. Earlier workouts hang on a rope, each with its date, a
  ring showing how much of it was done, and a card. The rope ends at the next workout, which is where
  the page opens. Scrolling slides a bead along the rope, cards glide in and rings fill. People who
  asked their phone for less motion get the same page, still. A coach who is also a trainee switches
  here, and back, from the menu.
- **T2, confirming a workout.** One page. Each line of the workout has a check for "done" and room for
  a note, which is the feedback the coaches read. Nothing starts as checked. Then the overall
  difficulty (1 to 5), the day, and a final confirmation that cannot be undone. With no reception the
  confirmation is kept on the phone and sent later.

## Coaches

- **C1, trainees.** Who needs a new workout comes first, with how the last one went. Then who has an
  open workout and for how long; ten days or more is marked in red.
- **C2, a trainee.** The same timeline, then the open workout or the box for writing a new one.
- **C3, writing a workout.** Free text, a line per exercise. What was not done last time, the
  trainee's notes and the latest private note stay in sight above the box. Back and next buttons move
  between everyone waiting, without saving. A template or the previous workout can be loaded and edited.
  "Save and go to the next" moves straight on, because a coach writes 10 to 15 of these in a row.
- **C4, adding or editing a trainee.** Name and Google address. Trainees with history are archived and
  never deleted.
- **C5, templates.** Create, edit, search and delete.
- **C6, statistics.** Workouts, completion and difficulty per week for 12 weeks, the spread of
  difficulty, and a sortable table that answers "who has not trained for a while?".
- **C7, coaches.** Managers add and remove coaches.
- **C8, private notes.** Notes about a trainee that only coaches can read.
- **C9, a workout that was already done.** Entered by a coach after the fact, without feedback.
