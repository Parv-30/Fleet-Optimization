import { Anchor, BookOpen, ChartScatter, History, Menu, Moon, Navigation, Sun, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useDarkMode } from '../useDarkMode';

const NAV_LINKS = [
  { to: '/plan', label: 'Plan', icon: Navigation },
  { to: '/results', label: 'Results', icon: ChartScatter },
  { to: '/history', label: 'History', icon: History },
  { to: '/method', label: 'Method', icon: BookOpen },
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

// The sidebar is brand navy in both themes, so its colors do not follow tokens.
const ITEM =
  'flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-white';
const ITEM_IDLE = 'text-white/70 hover:bg-white/10 hover:text-white';

function Brand({ onClick }: { onClick?: () => void }) {
  return (
    <Link
      to="/"
      onClick={onClick}
      className="flex items-center gap-2 rounded-lg px-1 text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10">
        <Anchor size={16} aria-hidden="true" />
      </span>
      <span className="text-sm font-bold tracking-tight">Q-Fleet AI</span>
    </Link>
  );
}

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const [isDark, toggleDark] = useDarkMode();
  return (
    <div className="flex min-h-full flex-col gap-6 p-3">
      <div className="pt-1">
        <Brand onClick={onNavigate} />
      </div>
      <nav aria-label="Primary" className="flex flex-col gap-1">
        {NAV_LINKS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={onNavigate}
            className={({ isActive }) => `${ITEM} ${isActive ? 'bg-white/15 text-white' : ITEM_IDLE}`}
          >
            <Icon size={17} aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>
      <button type="button" role="switch" aria-checked={isDark} onClick={toggleDark} className={`mt-auto ${ITEM} ${ITEM_IDLE}`}>
        {isDark ? <Moon size={17} aria-hidden="true" /> : <Sun size={17} aria-hidden="true" />}
        Dark mode
        <span className="ml-auto text-xs text-white/50" aria-hidden="true">
          {isDark ? 'On' : 'Off'}
        </span>
      </button>
    </div>
  );
}

export default function Layout() {
  // A modal <dialog> provides the focus trap, Escape key and inert background.
  const drawer = useRef<HTMLDialogElement>(null);
  const closeDrawer = () => drawer.current?.close();

  const path = useLocation().pathname.replace(/(.)\/$/, '$1');
  useEffect(() => {
    document.title = path === '/' ? HOME_TITLE : `${TITLES[path] ?? 'Page not found'} · Q-Fleet AI`;
  }, [path]);

  // An open drawer must not stay modal once the window reaches desktop width.
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const onChange = () => {
      if (desktop.matches) drawer.current?.close();
    };
    desktop.addEventListener('change', onChange);
    return () => desktop.removeEventListener('change', onChange);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground lg:flex-row">
      <aside className="print-hide sticky top-0 hidden h-screen w-52 shrink-0 overflow-y-auto bg-brand-navy lg:block">
        <SidebarBody />
      </aside>

      <header className="sticky top-0 z-40 flex items-center justify-between bg-brand-navy px-3 py-2 lg:hidden">
        <Brand />
        <button
          type="button"
          onClick={() => drawer.current?.showModal()}
          aria-label="Open menu"
          aria-haspopup="dialog"
          className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-white hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <Menu size={20} aria-hidden="true" />
        </button>
      </header>

      <dialog
        ref={drawer}
        aria-label="Menu"
        onClick={(event) => {
          if (event.target === event.currentTarget) closeDrawer(); // backdrop
        }}
        className="print-hide m-0 h-full max-h-none w-64 max-w-[85vw] bg-brand-navy p-0 backdrop:bg-black/50"
      >
        <div className="relative h-full overflow-y-auto">
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close menu"
            className="absolute right-3 top-3 flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-white hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <X size={18} aria-hidden="true" />
          </button>
          <SidebarBody onNavigate={closeDrawer} />
        </div>
      </dialog>

      <main className="min-w-0 flex-1">
        <Outlet />
      </main>
    </div>
  );
}
