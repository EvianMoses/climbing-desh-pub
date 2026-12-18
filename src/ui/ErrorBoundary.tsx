import { Component, type ReactNode } from 'react';
import { Problem } from './Message.tsx';

/**
 * The last safety net: an error nobody expected, or a part of the site that did not load, shows a
 * message with a way forward instead of an empty screen. React offers this only as a class.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown) {
    console.error(error);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Problem
        title="משהו השתבש"
        text="הדף לא הצליח להיפתח. טעינה מחדש בדרך כלל פותרת את זה. מה שנשמר לא נמחק."
        action="טעינה מחדש"
        onAction={() => location.reload()}
      />
    );
  }
}
