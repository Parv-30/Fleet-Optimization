import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useDarkMode } from '../useDarkMode';
import Mark from './ui/Mark';

const NAV_LINKS = [
  { to: '/plan', label: 'Plan' },
  { to: '/results', label: 'Results' },
  { to: '/history', label: 'History' },
  { to: '/method', label: 'Method' },
];

const TITLES: Record<string, string> = {
  '/plan': 'Plan a voyage',
  '/results': 'Results',
  '/report': 'Voyage report',
  '/history': 'History',
  '/method': 'Method',
};
// The title index.html ships with, kept for the home page.
const HOME_TITLE = document.title;

const WRAP = 'mx-auto w-full max-w-[1200px] px-5 sm:px-10';

export default function Layout() {
  const [isDark, toggleDark] = useDarkMode();

  const path = useLocation().pathname.replace(/(.)\/$/, '$1');
  useEffect(() => {
    document.title = path === '/' ? HOME_TITLE : `${TITLES[path] ?? 'Page not found'} · Q-Fleet`;
  }, [path]);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Skip to content
      </a>

      <header className="border-b border-foreground">
        <div className={`${WRAP} flex min-h-[76px] flex-wrap items-center gap-x-3 sm:gap-x-8`}>
          <Link to="/" className="mr-auto flex items-center gap-3 font-serif text-[25px] text-foreground">
            <Mark />
            <span className="sr-only md:not-sr-only">Q-Fleet</span>
          </Link>
          <nav aria-label="Primary" className="flex items-center gap-4 sm:gap-8">
            {NAV_LINKS.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex min-h-10 items-center text-sm font-medium ${
                    isActive ? 'underline decoration-1 underline-offset-8' : 'hover:underline hover:decoration-stone hover:underline-offset-8'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <button
            type="button"
            role="switch"
            aria-checked={isDark}
            aria-label="Dark mode"
            title="Dark mode"
            onClick={toggleDark}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center hover:bg-muted"
          >
            <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true" focusable="false">
              <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" />
              <path d="M8 1a7 7 0 0 1 0 14Z" fill="currentColor" />
            </svg>
          </button>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
        <Outlet />
      </main>

      <footer className="mt-24 bg-panel text-panel-foreground">
        <div className={`${WRAP} flex items-center gap-3 py-10 font-serif text-xl`}>
          <Mark size={20} />
          Q-Fleet
        </div>
      </footer>
    </div>
  );
}
