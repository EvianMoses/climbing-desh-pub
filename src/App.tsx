import { Suspense, lazy } from 'react';
import { NotRegistered } from './pages/NotRegistered.tsx';
import { SignIn } from './pages/SignIn.tsx';
import { TraineePage } from './pages/TraineePage.tsx';
import { useSession, type Session } from './session.ts';
import { ErrorBoundary } from './ui/ErrorBoundary.tsx';
import { ThemeContext } from './ui/Menu.tsx';
import { Loading, Problem } from './ui/Message.tsx';
import { useTheme } from './ui/theme.ts';

// Loaded only for coaches: trainees never download it.
const CoachApp = lazy(() => import('./pages/coach/CoachApp.tsx'));

function Screen({ session }: { session: Session }) {
  if (session.state === 'loading') return <Loading />;
  if (session.state === 'signed-out') return <SignIn />;
  if (session.state === 'failed') {
    return (
      <Problem
        title="לא הצלחנו להתחבר"
        text="כנראה אין קליטה. נסו שוב בעוד רגע."
        action="ניסיון נוסף"
        onAction={session.retry}
      />
    );
  }

  const { role } = session;
  if (role.kind === 'trainee') return <TraineePage email={role.trainee.email} />;
  if (role.kind === 'none') return <NotRegistered email={role.email} />;

  return (
    <Suspense fallback={<Loading />}>
      <CoachApp coach={role.coach} />
    </Suspense>
  );
}

export default function App() {
  const session = useSession();
  const theme = useTheme();
  return (
    <ThemeContext value={theme}>
      <div className="wall" aria-hidden="true" />
      <ErrorBoundary>
        <Screen session={session} />
      </ErrorBoundary>
    </ThemeContext>
  );
}
