import { AlertTriangle, Play } from 'lucide-react';
import { useEffect, useRef } from 'react';
import Button from '../ui/Button';

interface Props {
  summary: string;
  /** Why the run is blocked, or ''. */
  problem: string;
  /** Message from the last failed run, or ''. */
  error: string;
  isLoading: boolean;
}

/** Stays at the bottom of the window, so Run is always in reach. */
export default function RunBar({ summary, problem, error, isLoading }: Props) {
  const bar = useRef<HTMLDivElement>(null);

  // The bar covers the bottom of the window, so a control focused under it (or
  // under the header) is scrolled clear. Hidden radios are measured by their visible label.
  useEffect(() => {
    const form = bar.current?.closest('form');
    if (!form) return;
    // Only for keyboard focus: scrolling during a mouse press moves the control
    // from under the pointer and the click is lost. :focus-visible cannot tell,
    // as text fields match it on click too.
    let pressed = false;
    const onPointer = () => (pressed = true);
    const onKey = () => (pressed = false);
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('keydown', onKey, true);
    const reveal = ({ target }: FocusEvent) => {
      if (pressed || !(target instanceof HTMLElement) || bar.current?.contains(target)) return;
      requestAnimationFrame(() => {
        if (!bar.current) return;
        const shown = (target.closest('label') ?? target).getBoundingClientRect();
        const below = shown.bottom + 8 - bar.current.getBoundingClientRect().top;
        // Narrow screens also have a sticky header, covering the top.
        const header = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
        const above = header + 8 - shown.top;
        if (below > 0) window.scrollBy({ top: below, behavior: 'instant' });
        else if (header > 0 && above > 0) window.scrollBy({ top: -above, behavior: 'instant' });
      });
    };
    form.addEventListener('focusin', reveal);
    return () => {
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('keydown', onKey, true);
      form.removeEventListener('focusin', reveal);
    };
  }, []);

  return (
    <div ref={bar} className="print-hide sticky bottom-0 z-30 -mx-4 border-t border-border bg-card px-4 py-3 shadow-lg lg:-mx-6 lg:px-6">
      {error && (
        <p role="alert" className="mb-2 flex max-h-24 items-start gap-2 overflow-y-auto text-sm text-destructive">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <p title={summary} className="line-clamp-2 text-xs text-muted-foreground sm:line-clamp-1">
            <span className="font-semibold text-foreground">Will search:</span> {summary}
          </p>
          {problem && <p className="mt-0.5 text-xs font-medium text-destructive">{problem}</p>}
          {isLoading && (
            <p role="status" className="mt-0.5 text-xs text-muted-foreground">
              Comparing plans. Larger searches take longer.
            </p>
          )}
        </div>
        <Button
          type="submit"
          loading={isLoading}
          disabled={problem !== ''}
          icon={<Play size={16} aria-hidden="true" />}
          className="shrink-0 sm:min-w-44"
        >
          {isLoading ? 'Searching…' : 'Run search'}
        </Button>
      </div>
    </div>
  );
}
