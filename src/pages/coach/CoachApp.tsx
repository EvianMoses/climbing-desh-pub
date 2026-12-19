import { useEffect, useRef, useState } from 'react';
import type { CoachRecord, TemplateRecord, TraineeRecord } from '../../data/records.ts';
import { watchTemplates, watchTrainees } from '../../data/watch.ts';
import { auth, db } from '../../firebase.ts';
import { Icon } from '../../ui/icons.tsx';
import { Loading, Problem } from '../../ui/Message.tsx';
import { go, useRoute, type Route } from '../../ui/route.ts';
import { Coaches } from './Coaches.tsx';
import { CoachContext } from './context.ts';
import { CoachTrainee } from './CoachTrainee.tsx';
import { Statistics } from './Statistics.tsx';
import { Templates } from './Templates.tsx';
import { TraineeList } from './TraineeList.tsx';

interface Report {
  id: number;
  text: string;
  where?: Route;
}

const TABS = [
  { page: 'trainees', label: 'מתאמנים' },
  { page: 'templates', label: 'תבניות' },
  { page: 'statistics', label: 'סטטיסטיקות' },
] as const;

/** Everything a coach sees (docs/SCREENS.md, C1–C9). */
export default function CoachApp({ coach, onTrainee }: { coach: CoachRecord; onTrainee: () => void }) {
  const route = useRoute();
  const [trainees, setTrainees] = useState<TraineeRecord[]>();
  const [templates, setTemplates] = useState<TemplateRecord[]>();
  const [broken, setBroken] = useState(false);
  const [reports, setReports] = useState<Report[]>([]);

  useEffect(() => {
    const fail = (error: Error) => {
      console.error(error);
      setBroken(true);
    };
    const stops = [watchTrainees(db, setTrainees, fail), watchTemplates(db, setTemplates, fail)];
    return () => stops.forEach((stop) => stop());
  }, []);

  // Coming back to the list returns to the same place in it; other pages place themselves.
  const listScroll = useRef(0);
  useEffect(() => {
    history.scrollRestoration = 'manual';
    if (route.page !== 'trainees') {
      if (route.page !== 'trainee') window.scrollTo(0, 0);
      return;
    }
    window.scrollTo(0, listScroll.current);
    const remember = () => {
      listScroll.current = window.scrollY;
    };
    window.addEventListener('scroll', remember, { passive: true });
    return () => window.removeEventListener('scroll', remember);
  }, [route.page]);

  if (broken) {
    return (
      <Problem
        title="משהו השתבש"
        text="לא הצלחנו לטעון את הנתונים."
        action="טעינה מחדש"
        onAction={() => location.reload()}
      />
    );
  }
  if (!trainees || !templates || !auth.currentUser) return <Loading />;

  const dismiss = (id: number) => setReports((all) => all.filter((r) => r.id !== id));
  const follow = (saving: Promise<unknown>, text: string, where?: Route) => {
    saving.catch((error: unknown) => {
      console.error(error);
      setReports((all) => [...all, { id: Date.now() + Math.random(), text, where }]);
    });
  };
  const tab = TABS.some((t) => t.page === route.page);

  return (
    <CoachContext
      value={{
        coach,
        author: { uid: auth.currentUser.uid, name: coach.name },
        trainees,
        templates,
        follow,
        onTrainee: trainees.some((t) => t.email === coach.email) ? onTrainee : null,
      }}
    >
      {route.page === 'trainees' && <TraineeList />}
      {route.page === 'trainee' && <CoachTrainee key={route.email} email={route.email} />}
      {route.page === 'templates' && <Templates />}
      {route.page === 'statistics' && <Statistics />}
      {route.page === 'coaches' && <Coaches />}

      {tab && (
        <nav className="tabs glass" aria-label="ניווט">
          {TABS.map(({ page, label }) => (
            <button
              key={page}
              type="button"
              aria-current={route.page === page ? 'page' : undefined}
              onClick={() => route.page !== page && go({ page }, { replace: true })}
            >
              <Icon name={page} />
              {label}
            </button>
          ))}
        </nav>
      )}

      {reports.length > 0 && (
        <div className="reports" role="alert">
          {reports.map(({ id, text, where }) => (
            <div key={id} className="report">
              <p className="error">{text}</p>
              <div className="row">
                {where && (
                  <button
                    type="button"
                    className="button small"
                    onClick={() => {
                      dismiss(id);
                      go(where);
                    }}
                  >
                    פתיחה
                  </button>
                )}
                <button type="button" className="button small quiet" onClick={() => dismiss(id)}>
                  סגירה
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </CoachContext>
  );
}
