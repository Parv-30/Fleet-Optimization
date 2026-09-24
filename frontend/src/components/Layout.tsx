import { Anchor, LogOut, Menu, Moon, Sun, X } from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useDarkMode } from '../useDarkMode';

const NAV_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/voyage-setup', label: 'Voyage Setup', end: false },
  { to: '/about', label: 'About', end: false },
];

function navLinkClass({ isActive }: { isActive: boolean }): string {
  return `cursor-pointer rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-ring ${
    isActive
      ? 'bg-muted text-foreground'
      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
  }`;
}

/**
 * DarkModeToggle -- a labelled sliding switch (sun/moon icons + track/thumb),
 * not a bare icon button, per the task's explicit requirement for "a real,
 * clearly-labeled switch/button, not just a tiny icon with no visible
 * state." Reused identically on every page via Layout so the toggle is
 * genuinely present everywhere, not just on one screen.
 */
function DarkModeToggle({ isDark, onToggle }: { isDark: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      onClick={onToggle}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="group relative flex h-9 w-16 shrink-0 cursor-pointer items-center rounded-full border border-border bg-muted px-1 transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background"
    >
      <Sun
        size={14}
        aria-hidden="true"
        className={`absolute left-1.5 transition-opacity duration-200 ${isDark ? 'opacity-40' : 'opacity-100 text-accent'}`}
      />
      <Moon
        size={14}
        aria-hidden="true"
        className={`absolute right-1.5 transition-opacity duration-200 ${isDark ? 'opacity-100 text-accent' : 'opacity-40'}`}
      />
      <span
        className={`z-10 flex h-7 w-7 items-center justify-center rounded-full bg-card shadow-md transition-transform duration-200 ease-out ${
          isDark ? 'translate-x-7' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export default function Layout() {
  const [isDark, toggleDark] = useDarkMode();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { isLoggedIn, logout } = useAuth();
  const navigate = useNavigate();

  function handleGetStarted() {
    navigate(isLoggedIn ? '/voyage-setup' : '/login');
  }

  function handleLogout() {
    logout();
    navigate('/');
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur-none">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <NavLink to="/" className="flex cursor-pointer items-center gap-3" aria-label="Q-Fleet AI home">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Anchor size={18} aria-hidden="true" />
            </span>
            <span className="flex flex-col leading-tight">
              <span className="text-base font-bold tracking-tight text-foreground">Q-Fleet AI</span>
              <span className="hidden text-[11px] font-medium text-muted-foreground sm:block">
                Fleet Optimization Platform
              </span>
            </span>
          </NavLink>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
            {NAV_LINKS.map((link) => (
              <NavLink key={link.to} to={link.to} end={link.end} className={navLinkClass}>
                {link.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            {isLoggedIn ? (
              <div className="hidden items-center gap-2 lg:flex">
                <span
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-sm font-bold text-white"
                  aria-hidden="true"
                >
                  Q
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors duration-200 hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <LogOut size={15} aria-hidden="true" />
                  Log out
                </button>
              </div>
            ) : (
              <>
                <NavLink
                  to="/login"
                  className="hidden cursor-pointer rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors duration-200 hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring lg:inline-flex"
                >
                  Log in
                </NavLink>
                <button
                  type="button"
                  onClick={handleGetStarted}
                  className="hidden cursor-pointer items-center rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-card lg:inline-flex"
                >
                  Get Started
                </button>
              </>
            )}
            <DarkModeToggle isDark={isDark} onToggle={toggleDark} />
            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileOpen}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-border text-foreground transition-colors duration-200 hover:bg-muted focus:outline-none focus:ring-2 focus:ring-ring md:hidden"
            >
              {mobileOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <nav
            className="flex flex-col gap-1 border-t border-border px-4 py-3 md:hidden"
            aria-label="Primary mobile"
          >
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={navLinkClass}
                onClick={() => setMobileOpen(false)}
              >
                {link.label}
              </NavLink>
            ))}
            {isLoggedIn ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  handleLogout();
                }}
                className="cursor-pointer rounded-lg px-3 py-2 text-left text-sm font-medium text-muted-foreground transition-colors duration-200 hover:bg-muted hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              >
                Log out
              </button>
            ) : (
              <NavLink to="/login" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                Log in
              </NavLink>
            )}
          </nav>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-border bg-card">
        <div className="mx-auto grid max-w-[1400px] grid-cols-1 gap-10 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          <div className="flex flex-col gap-3 sm:col-span-2 lg:col-span-1">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <Anchor size={14} aria-hidden="true" />
              </span>
              <span className="text-sm font-bold text-foreground">Q-Fleet AI</span>
            </div>
            <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
              Decision-support platform for maritime fleet operators — predictive fuel &amp; cost
              modeling, lifecycle emissions, and multi-objective voyage optimization.
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-foreground">Platform</h3>
            <nav className="flex flex-col gap-2 text-xs" aria-label="Footer platform">
              <NavLink to="/" end className="cursor-pointer font-medium text-muted-foreground transition-colors duration-200 hover:text-foreground">
                Home
              </NavLink>
              <NavLink to="/voyage-setup" className="cursor-pointer font-medium text-muted-foreground transition-colors duration-200 hover:text-foreground">
                Voyage Setup
              </NavLink>
              <NavLink to="/about" className="cursor-pointer font-medium text-muted-foreground transition-colors duration-200 hover:text-foreground">
                About
              </NavLink>
            </nav>
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-foreground">Methodology</h3>
            <nav className="flex flex-col gap-2 text-xs" aria-label="Footer methodology">
              <NavLink to="/about" className="cursor-pointer font-medium text-muted-foreground transition-colors duration-200 hover:text-foreground">
                Prediction models
              </NavLink>
              <NavLink to="/about" className="cursor-pointer font-medium text-muted-foreground transition-colors duration-200 hover:text-foreground">
                Emissions methodology
              </NavLink>
              <NavLink to="/about" className="cursor-pointer font-medium text-muted-foreground transition-colors duration-200 hover:text-foreground">
                Optimization approach
              </NavLink>
            </nav>
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-foreground">Get started</h3>
            <nav className="flex flex-col gap-2 text-xs" aria-label="Footer get started">
              <NavLink to="/voyage-setup" className="cursor-pointer font-medium text-muted-foreground transition-colors duration-200 hover:text-foreground">
                Start a voyage optimization
              </NavLink>
              {isLoggedIn ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="cursor-pointer text-left font-medium text-muted-foreground transition-colors duration-200 hover:text-foreground"
                >
                  Log out
                </button>
              ) : (
                <NavLink to="/login" className="cursor-pointer font-medium text-muted-foreground transition-colors duration-200 hover:text-foreground">
                  Log in
                </NavLink>
              )}
            </nav>
          </div>
        </div>
        <div className="border-t border-border px-4 py-4 text-center text-[11px] text-muted-foreground sm:px-6">
          © {new Date().getFullYear()} Q-Fleet AI. Decision support for green fleet optimization.
        </div>
      </footer>
    </div>
  );
}
