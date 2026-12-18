import { useState } from 'react';
import type { TraineeRecord } from '../../data/records.ts';
import { addTrainee, deleteTraineeWithoutHistory, updateTrainee } from '../../data/trainees.ts';
import { db } from '../../firebase.ts';
import { ConfirmButton } from '../../ui/ConfirmButton.tsx';
import { go } from '../../ui/route.ts';
import { Sheet } from '../../ui/Sheet.tsx';
import { useCoach } from './context.ts';
import { PersonFields, explainSave } from './PersonFields.tsx';

/** A new trainee, or an existing one's details (docs/SCREENS.md, C4). */
export function TraineeSheet({ trainee, onClose }: { trainee?: TraineeRecord; onClose: () => void }) {
  const { follow } = useCoach();
  const [name, setName] = useState(trainee?.name ?? '');
  const [email, setEmail] = useState(trainee?.email ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    if (trainee) {
      follow(updateTrainee(db, trainee.email, { name }), `השם של ${trainee.name} לא נשמר.`);
      onClose();
      return;
    }
    setBusy(true);
    setError('');
    try {
      const added = await addTrainee(db, { name, email });
      onClose();
      go({ page: 'trainee', email: added });
    } catch (e) {
      setError(explainSave(e, 'הכתובת הזו כבר רשומה כמתאמן. אולי בארכיון?'));
      setBusy(false);
    }
  };

  const setActive = (active: boolean) => {
    follow(updateTrainee(db, trainee!.email, { active }), `השינוי אצל ${trainee!.name} לא נשמר.`);
    onClose();
  };
  const remove = () => {
    go({ page: 'trainees' }, { replace: true });
    follow(deleteTraineeWithoutHistory(db, trainee!.email), `המחיקה של ${trainee!.name} לא הצליחה.`);
  };
  const noHistory = trainee && trainee.lastPerformedOn === null && trainee.openWorkoutId === null;

  return (
    <Sheet label={trainee ? 'עריכת מתאמן' : 'מתאמן חדש'} onClose={onClose}>
      <div className="sheet-head">
        <h2>{trainee ? 'עריכת מתאמן' : 'מתאמן חדש'}</h2>
        <button type="button" className="text-button" onClick={onClose}>
          ביטול
        </button>
      </div>
      <PersonFields
        name={name}
        email={email}
        fixedEmail={trainee !== undefined}
        busy={busy}
        error={error}
        action={trainee ? 'שמירה' : 'הוספה'}
        onName={setName}
        onEmail={setEmail}
        onSubmit={() => void save()}
      />
      {trainee?.active && (
        <ConfirmButton
          label="העברה לארכיון"
          question={`להעביר את ${trainee.name} לארכיון? ההיסטוריה נשמרת, ואפשר להחזיר בכל רגע.`}
          action="העברה"
          onConfirm={() => setActive(false)}
        />
      )}
      {trainee && !trainee.active && (
        <button type="button" className="button quiet" onClick={() => setActive(true)}>
          החזרה מהארכיון
        </button>
      )}
      {noHistory && (
        <ConfirmButton
          label="מחיקת המתאמן"
          question={`למחוק את ${trainee.name}? אפשר למחוק רק מתאמן בלי אימונים, למשל כשהמייל הוקלד לא נכון.`}
          action="מחיקה"
          onConfirm={remove}
        />
      )}
    </Sheet>
  );
}
