import { useId, type KeyboardEvent, type ReactNode } from 'react';

interface TabsProps<T extends string> {
  /** Accessible name of the tab list (not shown). */
  label: string;
  tabs: readonly { id: T; label: ReactNode; icon?: ReactNode }[];
  value: T;
  onChange: (id: T) => void;
  /** Content of the selected tab. */
  children: ReactNode;
  className?: string;
}

export default function Tabs<T extends string>({ label, tabs, value, onChange, children, className = '' }: TabsProps<T>) {
  const baseId = useId();
  const panelId = `${baseId}-panel`;

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = tabs.findIndex((tab) => tab.id === value);
    const next = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onChange(tabs[next].id);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }

  return (
    <div className={`min-w-0 ${className}`}>
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={handleKeyDown}
        className="print-hide flex gap-1 overflow-x-auto shadow-[inset_0_-1px_0_rgb(var(--color-border-rgb))]"
      >
        {tabs.map((tab) => {
          const selected = tab.id === value;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`${baseId}-${tab.id}`}
              aria-selected={selected}
              aria-controls={panelId}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab.id)}
              className={`flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-3 py-2 text-sm font-semibold transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                selected
                  ? 'border-accent text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={panelId} aria-labelledby={`${baseId}-${value}`} className="pt-4">
        {children}
      </div>
    </div>
  );
}
