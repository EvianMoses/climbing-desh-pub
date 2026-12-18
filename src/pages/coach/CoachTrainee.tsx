import { useState } from 'react';
import type { CoachNoteRecord, TraineeRecord, WorkoutRecord } from '../../data/records.ts';
import { watchCoachNotes } from '../../data/watch.ts';
import { deleteOpenWorkout } from '../../data/workouts.ts';
import { israelDayKey } from '../../domain/dates.ts';
import { db } from '../../firebase.ts';
import { ConfirmButton } from '../../ui/ConfirmButton.tsx';
import { editDraft, readDraft, saveDraft } from '../../ui/drafts.ts';
import { formatDay } from '../../ui/format.ts';
import { Header } from '../../ui/Header.tsx';
import { Icon } from '../../ui/icons.tsx';
import { Loading, Problem } from '../../ui/Message.tsx';
import { goBack } from '../../ui/route.ts';
import { Timeline } from '../../ui/Timeline.tsx';
import { WorkoutLines } from '../../ui/WorkoutLines.tsx';
import { useTraineeFile } from '../useTraineeFile.ts';
import { useCoach, useLive } from './context.ts';
import { NotesSheet } from './NotesSheet.tsx';
import { PastWorkoutSheet } from './PastWorkoutSheet.tsx';
import { TraineeSheet } from './TraineeSheet.tsx';
import { EditWorkout, NewWorkout } from './WriteWorkout.tsx';

/** What this coach wrote and was not saved, next to the workout that is open. Kept until they let it go. */
function LeftDraft({ name, open }: { name: string; open: WorkoutRecord }) {
  const [text, setText] = useState(() => readDraft(name));
  if (text.trim() === '' || text.trim() === open.text || open.unsent) return null;
  return (
    <div className="left-draft">
      <p className="muted">הטקסט הזה נשאר אצלך כטיוטה. הוא לא נשמר באימון הפתוח:</p>
      <p className="workout-text">{text}</p>
      <button
        type="button"
        className="button small quiet"
        onClick={() => {
          saveDraft(name, '');
          setText('');
        }}
      >
        מחיקת הטיוטה
      </button>
    </div>
  );
}

function OpenWorkout({ trainee, workout }: { trainee: TraineeRecord; workout: WorkoutRecord }) {
  const { follow } = useCoach();
  const [editing, setEditing] = useState(false);
  if (editing) return <EditWorkout trainee={trainee} workout={workout} onDone={() => setEditing(false)} />;
  const written = formatDay(israelDayKey(workout.writtenOn), israelDayKey(new Date()));
  return (
    <section className="card glass clear">
      <div>
        <h2>האימון הפתוח</h2>
        <p className="muted">
          מאת {workout.authorName}, {written}
        </p>
      </div>
      <WorkoutLines text={workout.text} />
      {workout.unsent && <p className="muted unsent">יישלח כשתחזור הקליטה</p>}
      <div className="row">
        <button type="button" className="button quiet grow" onClick={() => setEditing(true)}>
          עריכה
        </button>
        <ConfirmButton
          label="מחיקה"
          question="למחוק את האימון הפתוח? אחר כך אפשר לכתוב חדש."
          action="מחיקה"
          onConfirm={() =>
            follow(
              deleteOpenWorkout(db, trainee.email, workout.id),
              `המחיקה אצל ${trainee.name} לא הצליחה. ייתכן שהאימון כבר אושר.`,
            )
          }
        />
      </div>
      <LeftDraft name={trainee.email} open={workout} />
      <LeftDraft name={editDraft(trainee.email)} open={workout} />
    </section>
  );
}

/** A trainee's page for coaches: the history, then the open workout or writing a new one (docs/SCREENS.md, C2). */
export function CoachTrainee({ email }: { email: string }) {
  const { trainee, open, timeline, ready, broken, next, showOlder } = useTraineeFile(email);
  const notes = useLive<CoachNoteRecord[] | null>((to, onError) => watchCoachNotes(db, email, to, onError), email);
  const [sheet, setSheet] = useState<'none' | 'edit' | 'notes' | 'past'>('none');

  if (broken) {
    return <Problem title="המתאמן לא נמצא" text="ייתכן שנמחק." action="חזרה לרשימה" onAction={goBack} />;
  }
  if (!ready || !trainee || !timeline) return <Loading />;

  const hasHistory = timeline.done.length > 0;
  const noteCount = notes?.length ?? 0;
  const openNotes = () => setSheet('notes');
  return (
    <main className="page">
      <Header
        title={trainee.name}
        address={trainee.email}
        start={
          <button type="button" className="icon-button" aria-label="חזרה" onClick={goBack}>
            <Icon name="back" />
          </button>
        }
      >
        <button
          type="button"
          className={noteCount > 0 ? 'button small with-icon' : 'button small outline with-icon'}
          onClick={openNotes}
        >
          <Icon name="note" />
          הערות
          {noteCount > 0 && <span className="count">{noteCount}</span>}
        </button>
        <button type="button" className="icon-button" aria-label="עריכת מתאמן" onClick={() => setSheet('edit')}>
          <Icon name="edit" />
        </button>
      </Header>

      {hasHistory && <Timeline timeline={timeline} today={israelDayKey(new Date())} onOlder={showOlder} />}

      <div ref={next} className={hasHistory ? 'next roped' : 'next'}>
        {open ? (
          <OpenWorkout key={open.id} trainee={trainee} workout={open} />
        ) : trainee.active ? (
          <NewWorkout trainee={trainee} last={timeline.done.at(-1)} notes={notes} onNotes={openNotes} />
        ) : (
          <section className="card glass clear">
            <p>{trainee.name} בארכיון. כדי לכתוב אימון חדש, מחזירים לפעילות בעריכת המתאמן.</p>
          </section>
        )}
      </div>
      <button type="button" className="button quiet" onClick={() => setSheet('past')}>
        הוספת אימון שכבר בוצע
      </button>

      {sheet === 'edit' && <TraineeSheet trainee={trainee} onClose={() => setSheet('none')} />}
      {sheet === 'notes' && <NotesSheet trainee={trainee} notes={notes} onClose={() => setSheet('none')} />}
      {sheet === 'past' && <PastWorkoutSheet trainee={trainee} onClose={() => setSheet('none')} />}
    </main>
  );
}
