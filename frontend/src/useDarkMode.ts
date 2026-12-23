import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'qfleet-theme';

// One shared value, so the sidebar toggle also updates charts and the globe.
let current: boolean | null = null;
const listeners = new Set<() => void>();

function getInitialTheme(): boolean {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'dark') return true;
    if (stored === 'light') return false;
  } catch {
    // localStorage unavailable; fall through to system preference
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function getSnapshot(): boolean {
  if (current === null) {
    current = getInitialTheme();
    document.documentElement.classList.toggle('dark', current);
  }
  return current;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function toggle() {
  current = !getSnapshot();
  document.documentElement.classList.toggle('dark', current);
  try {
    localStorage.setItem(STORAGE_KEY, current ? 'dark' : 'light');
  } catch {
    // ignore write failures (private browsing, etc.)
  }
  listeners.forEach((listener) => listener());
}

export function useDarkMode(): [boolean, () => void] {
  return [useSyncExternalStore(subscribe, getSnapshot), toggle];
}
