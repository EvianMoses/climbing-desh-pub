// Where a coach is in the app. Kept in the browser's history, so the phone's back button works,
// and not in the address, so no trainee's email ends up in a link.

import { useSyncExternalStore } from 'react';

export type Route =
  | { page: 'trainees' }
  | { page: 'trainee'; email: string }
  | { page: 'templates' }
  | { page: 'statistics' }
  | { page: 'coaches' };

interface Entry {
  route: Route;
  /** How many app pages are behind this one. */
  depth: number;
}

const HOME: Entry = { route: { page: 'trainees' }, depth: 0 };
const listeners = new Set<() => void>();
const current = (): Entry => (history.state as Entry | null) ?? HOME;

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('popstate', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('popstate', listener);
  };
}

const entry = () => history.state as Entry | null; // the same object until the history changes

export function useRoute(): Route {
  return (useSyncExternalStore(subscribe, entry) ?? HOME).route;
}

/** `replace` swaps the current page, so "back" skips it. */
export function go(route: Route, options: { replace?: boolean } = {}) {
  const { depth } = current();
  if (options.replace) history.replaceState({ route, depth }, '');
  else history.pushState({ route, depth: depth + 1 }, '');
  listeners.forEach((listener) => listener());
}

/** Back to the previous page, or to the trainee list when there is none. */
export function goBack() {
  if (current().depth > 0) history.back();
  else go({ page: 'trainees' }, { replace: true });
}
