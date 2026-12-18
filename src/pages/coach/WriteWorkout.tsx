import { useEffect, useState } from 'react';
import type { CoachNoteRecord, TraineeRecord, WorkoutRecord } from '../../data/records.ts';
import { editOpenWorkout, planWorkout } from '../../data/workouts.ts';
import { nextInQueue, workoutQueue } from '../../domain/coach.ts';
import { db } from '../../firebase.ts';
import { Icon } from '../../ui/icons.tsx';
import { editDraft, readDraft, saveDraft } from '../../ui/drafts.ts';
import { go } from '../../ui/route.ts';
import { useCoach } from './context.ts';
import { NotesUnknown } from './NotesSheet.tsx';
import { WorkoutText, type Draft } from './WorkoutText.tsx';

/** One line on how the last workout went, to have in sight while writing. */
function lastTime({ feedback }: WorkoutRecord): string {
  if (!feedback) return 'האימון האחרון הוזן אחרי הביצוע, בלי פידבק.';
  const note = feedback.note ? `, ״${feedback.note}״` : '';
  return `פעם קודמת: ${feedback.percent}%, קושי ${feedback.difficulty} מתוך 5${note}`;
}

/** The coaches' latest note, where nobody can miss it before writing. Opens them all. */
function NotesFirst({ notes, onOpen }: { notes: CoachNoteRecord[] | null | undefined; onOpen: () => void }) {
  if (notes === null) return <NotesUnknown />;
  if (!notes || notes.length === 0) return null;
  const [latest] = notes;
  return (
    <button type="button" className="notes-first" onClick={onOpen}>
      <Icon name="note" />
      <span>
        <strong>{notes.length === 1 ? 'יש הערת מאמנים אחת' : `יש ${notes.length} הערות מאמנים`}</strong>
        <span className="latest">
          {latest.authorName}: {latest.text}
        </span>
      </span>
      <span className="open">לקריאה</span>
    </button>
  );
}

interface NewProps {
  trainee: TraineeRecord;
  last?: WorkoutRecord;
  /** The coaches' notes about the trainee, newest first. Null when they could not be loaded. */
  notes: CoachNoteRecord[] | null | undefined;
  onNotes: () => void;
}

/** Writing a trainee's next workout, and straight on to the next trainee (docs/SCREENS.md, C3). */
export function NewWorkout({ trainee, last, notes, onNotes }: NewProps) {
  const { author, trainees, follow } = useCoach();
  const { email } = trainee;
  const [draft, setDraft] = useState<Draft>(() => {
    // Also a change to the last workout that was not saved, because the trainee confirmed it first.
    const saved = [readDraft(email), readDraft(editDraft(email))];
    // Leaves out a draft that was already sent, before the app could clear it.
    return { text: saved.filter((text) => text.trim() !== '' && text.trim() !== last?.text).join('\n\n') };
  });
  useEffect(() => {
    if (readDraft(editDraft(email)) === '') return;
    saveDraft(email, draft.text);
    saveDraft(editDraft(email), '');
  }, []);
  const next = nextInQueue(trainees, email);
  const waiting = workoutQueue(trainees).filter((t) => t.email !== email).length;

  const change = (value: Draft) => {
    setDraft(value);
    saveDraft(email, value.text);
  };

  const save = (onward: boolean) => {
    const { text } = draft;
    const saving = planWorkout(db, author, email, draft).then(() => {
      if (readDraft(email) === text) saveDraft(email, '');
    });
    follow(saving, `האימון של ${trainee.name} לא נשמר. הטקסט נשאר אצלך כטיוטה.`, { page: 'trainee', email });
    if (onward && next) go({ page: 'trainee', email: next.email }, { replace: true });
  };

  const empty = draft.text.trim() === '';
  return (
    <section className="card glass clear">
      <div>
        <h2>אימון חדש ל{trainee.name}</h2>
        {last && <p className="muted note">{lastTime(last)}</p>}
      </div>
      <NotesFirst notes={notes} onOpen={onNotes} />
      <WorkoutText label="האימון" draft={draft} onChange={change} previous={last?.text} />
      {next && (
        <>
          <button type="button" className="button" disabled={empty} onClick={() => save(true)}>
            שמירה ומעבר ל{next.name}
          </button>
          <p className="muted center-text">
            {waiting === 1 ? 'עוד מתאמן אחד מחכה לאימון' : `עוד ${waiting} מתאמנים מחכים לאימון`}
          </p>
        </>
      )}
      <button type="button" className={next ? 'button quiet' : 'button'} disabled={empty} onClick={() => save(false)}>
        שמירה
      </button>
    </section>
  );
}

interface EditProps {
  trainee: TraineeRecord;
  workout: WorkoutRecord;
  onDone: () => void;
}

/** Changing the open workout, until the trainee confirms it. */
export function EditWorkout({ trainee, workout, onDone }: EditProps) {
  const { follow } = useCoach();
  const [draft, setDraft] = useState<Draft>({ text: workout.text });
  const name = editDraft(trainee.email);
  const change = (value: Draft) => {
    setDraft(value);
    saveDraft(name, value.text);
  };
  const save = () => {
    const { text } = draft;
    const saving = editOpenWorkout(db, trainee.email, workout.id, text).then(() => {
      if (readDraft(name) === text) saveDraft(name, '');
    });
    follow(
      saving,
      `השינוי באימון של ${trainee.name} לא נשמר. ייתכן שהאימון כבר אושר. הטקסט נשאר אצלך כטיוטה.`,
      { page: 'trainee', email: trainee.email },
    );
    onDone();
  };
  const cancel = () => {
    saveDraft(name, '');
    onDone();
  };
  return (
    <section className="card glass clear">
      <h2>עריכת האימון</h2>
      <WorkoutText label="האימון" draft={draft} onChange={change} />
      <div className="row">
        <button type="button" className="button grow" disabled={draft.text.trim() === ''} onClick={save}>
          שמירה
        </button>
        <button type="button" className="button quiet" onClick={cancel}>
          ביטול
        </button>
      </div>
    </section>
  );
}
