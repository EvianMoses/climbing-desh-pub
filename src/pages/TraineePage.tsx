import { useState } from 'react';
import type { TraineeRecord } from '../data/records.ts';
import { israelDayKey } from '../domain/dates.ts';
import { Header } from '../ui/Header.tsx';
import { Icon } from '../ui/icons.tsx';
import { Menu } from '../ui/Menu.tsx';
import { Loading, Problem } from '../ui/Message.tsx';
import { Timeline } from '../ui/Timeline.tsx';
import { WorkoutLines } from '../ui/WorkoutLines.tsx';
import { ConfirmSheet } from './ConfirmSheet.tsx';
import { useTraineeFile } from './useTraineeFile.ts';

// Any coach may write the next workout or read the feedback, so no coach is named here (ADR-022).
function emptyMessage(trainee: TraineeRecord, hasHistory: boolean): string {
  if (!trainee.active) return 'החשבון שלך בארכיון. אפשר לראות כאן את האימונים הקודמים.';
  if (hasHistory) return 'האימון הבא שלך עוד לא נכתב. הוא יופיע כאן כשיהיה מוכן.';
  return 'ברוכים הבאים! האימון הראשון שלך יופיע כאן כשיהיה מוכן.';
}

interface Props {
  email: string;
  /** For a coach who is also a trainee: back to the coaches' side (ADR-027). */
  onCoach?: () => void;
}

/** The trainee's only page: everything they did, then the next workout (docs/SCREENS.md, T1). */
export function TraineePage({ email, onCoach }: Props) {
  const { trainee, open, timeline, ready, broken, next, showOlder } = useTraineeFile(email);
  const [confirming, setConfirming] = useState(false);
  const [outcome, setOutcome] = useState<'none' | 'sent' | 'failed'>('none');

  if (broken) {
    return (
      <Problem
        title="משהו השתבש"
        text="לא הצלחנו לטעון את האימונים."
        action={onCoach ? 'מעבר למצב מאמן' : 'טעינה מחדש'}
        onAction={onCoach ?? (() => location.reload())}
      />
    );
  }
  if (!ready || !trainee || !timeline) return <Loading />;

  const hasHistory = timeline.done.length > 0;

  return (
    <div className="page">
      <Header
        start={
          <Menu name={trainee.name}>
            {onCoach && (
              <button type="button" className="menu-row" onClick={onCoach}>
                <Icon name="coaches" />
                מעבר למצב מאמן
              </button>
            )}
          </Menu>
        }
        title={`האימונים של ${trainee.name}`}
      />

      {hasHistory && <Timeline timeline={timeline} today={israelDayKey(new Date())} onOlder={showOlder} />}

      <div ref={next} className={hasHistory ? 'next roped' : 'next'}>
        {open ? (
          <section className="card glass clear">
            <div>
              <h2>האימון הבא שלך</h2>
              <p className="muted">מאת {open.authorName}</p>
            </div>
            <WorkoutLines text={open.text} />
            {outcome === 'failed' && (
              <p className="error" role="alert">
                האישור לא נשמר. ייתכן שהאימון השתנה בינתיים. בדקו ונסו שוב.
              </p>
            )}
            {trainee.active && (
              <button type="button" className="button" onClick={() => setConfirming(true)}>
                סיימתי את האימון
              </button>
            )}
          </section>
        ) : (
          <section className="card glass clear" role="status">
            {outcome === 'sent' && <p>תודה! הפידבק שלך עבר לצוות המאמנים.</p>}
            {outcome === 'failed' && (
              <p className="error">האישור לא נשמר, כי האימון כבר לא פתוח. כדאי לעדכן את אחד המאמנים.</p>
            )}
            <p>{emptyMessage(trainee, hasHistory)}</p>
          </section>
        )}
      </div>

      {confirming && open && (
        <ConfirmSheet
          trainee={trainee}
          workout={open}
          onClose={() => setConfirming(false)}
          onSent={(saved) => {
            setConfirming(false);
            setOutcome('sent');
            saved.catch((error: unknown) => {
              console.error(error);
              setOutcome('failed');
            });
          }}
        />
      )}
    </div>
  );
}
