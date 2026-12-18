import { useId, useState } from 'react';
import { addCoachNote, deleteCoachNote, updateCoachNote } from '../../data/coachNotes.ts';
import type { CoachNoteRecord, TraineeRecord } from '../../data/records.ts';
import { israelDayKey } from '../../domain/dates.ts';
import { COACH_NOTE_MAX_LENGTH } from '../../domain/types.ts';
import { db } from '../../firebase.ts';
import { ConfirmButton } from '../../ui/ConfirmButton.tsx';
import { formatDay } from '../../ui/format.ts';
import { Sheet } from '../../ui/Sheet.tsx';
import { useCoach } from './context.ts';

interface NoteBoxProps {
  label: string;
  start?: string;
  action: string;
  onSave: (text: string) => void;
  onCancel?: () => void;
}

function NoteBox({ label, start = '', action, onSave, onCancel }: NoteBoxProps) {
  const id = useId();
  const [text, setText] = useState(start);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        rows={3}
        maxLength={COACH_NOTE_MAX_LENGTH}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="row">
        <button
          type="button"
          className="button small"
          disabled={text.trim() === ''}
          onClick={() => {
            onSave(text);
            setText('');
          }}
        >
          {action}
        </button>
        {onCancel && (
          <button type="button" className="button small quiet" onClick={onCancel}>
            ביטול
          </button>
        )}
      </div>
    </div>
  );
}

/** No notes on this phone and no reception: not the same as no notes. */
export function NotesUnknown() {
  return (
    <p className="error" role="status">
      לא הצלחנו לבדוק אם יש הערות מאמנים. צריך קליטה.
    </p>
  );
}

interface Props {
  trainee: TraineeRecord;
  /** Null when they could not be loaded. */
  notes: CoachNoteRecord[] | null | undefined;
  onClose: () => void;
}

/** The coaches' private notes about a trainee (docs/SCREENS.md, C8; ADR-015). Never shown to trainees. */
export function NotesSheet({ trainee, notes, onClose }: Props) {
  const { coach, follow } = useCoach();
  const [editing, setEditing] = useState<string | null>(null);
  const today = israelDayKey(new Date());
  const problem = `ההערה על ${trainee.name} לא נשמרה.`;

  return (
    <Sheet label="הערות מאמנים" onClose={onClose}>
      <div className="sheet-head">
        <h2>הערות על {trainee.name}</h2>
        <button type="button" className="text-button" onClick={onClose}>
          סגירה
        </button>
      </div>
      <p className="muted">רק המאמנים רואים את ההערות. המתאמנים לא רואים אותן.</p>
      <NoteBox
        label="הערה חדשה"
        action="הוספה"
        onSave={(text) => follow(addCoachNote(db, coach, trainee.email, text), problem)}
      />
      {notes === null && <NotesUnknown />}
      {notes?.map((note) => (
        <article key={note.id} className="coach-note">
          {editing === note.id ? (
            <NoteBox
              label="עריכת ההערה"
              start={note.text}
              action="שמירה"
              onCancel={() => setEditing(null)}
              onSave={(text) => {
                follow(updateCoachNote(db, note.id, text), problem);
                setEditing(null);
              }}
            />
          ) : (
            <>
              <p className="muted">
                {note.authorName}
                {note.createdAt && `, ${formatDay(israelDayKey(note.createdAt), today)}`}
              </p>
              <p className="workout-text">{note.text}</p>
              <div className="row">
                {note.authorEmail === coach.email && (
                  <button type="button" className="text-button" onClick={() => setEditing(note.id)}>
                    עריכה
                  </button>
                )}
                <ConfirmButton
                  label="מחיקה"
                  className="text-button"
                  question="למחוק את ההערה?"
                  action="מחיקה"
                  onConfirm={() => follow(deleteCoachNote(db, note.id), 'מחיקת ההערה לא הצליחה.')}
                />
              </div>
            </>
          )}
        </article>
      ))}
    </Sheet>
  );
}
