// The appearance setting (ADR-020): light, dark, or whatever the phone is set to.
// Saved on the device, so it applies before sign-in too. index.html applies it before the
// first paint, with the same key and rules: keep both in sync.

import { useEffect, useState } from 'react';

export type ThemeChoice = 'system' | 'light' | 'dark';
export type Theme = 'light' | 'dark';

export const THEME_KEY = 'theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';
const BACKGROUND: Record<Theme, string> = { light: '#edc8b4', dark: '#0f1f40' };

/** Anything unknown, or nothing saved, follows the phone. */
export function parseThemeChoice(saved: string | null): ThemeChoice {
  return saved === 'light' || saved === 'dark' ? saved : 'system';
}

export function resolveTheme(choice: ThemeChoice, phoneIsDark: boolean): Theme {
  if (choice === 'system') return phoneIsDark ? 'dark' : 'light';
  return choice;
}

function readChoice(): ThemeChoice {
  try {
    return parseThemeChoice(localStorage.getItem(THEME_KEY));
  } catch {
    return 'system'; // storage is blocked: the setting still works until the page closes
  }
}

function saveChoice(choice: ThemeChoice) {
  try {
    localStorage.setItem(THEME_KEY, choice);
  } catch {
    // Nothing to do: see readChoice.
  }
}

/** The current choice and a setter. Use once, at the top of the app. */
export function useTheme(): [ThemeChoice, (choice: ThemeChoice) => void] {
  const [choice, setChoice] = useState(readChoice);

  useEffect(() => {
    const phone = matchMedia(DARK_QUERY);
    const apply = () => {
      const theme = resolveTheme(choice, phone.matches);
      document.documentElement.dataset.theme = theme;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BACKGROUND[theme]);
    };
    apply();
    phone.addEventListener('change', apply);
    return () => phone.removeEventListener('change', apply);
  }, [choice]);

  return [
    choice,
    (next) => {
      saveChoice(next);
      setChoice(next);
    },
  ];
}
