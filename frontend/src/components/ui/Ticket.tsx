import type { ReactNode } from 'react';

interface TicketProps {
  /** Accessible name of the block. */
  label: string;
  /** Right-hand stub (below the main part on narrow screens). */
  stub: ReactNode;
  children: ReactNode;
  className?: string;
}

const NOTCH = 'absolute h-9 w-9 rounded-full bg-background print:hidden';

/** Solid ticket with a perforated stub. Inside it use opacity (not muted colours) for secondary text. */
export default function Ticket({ label, stub, children, className = '' }: TicketProps) {
  return (
    <section
      aria-label={label}
      className={`grid min-w-0 bg-panel text-panel-foreground print:border lg:grid-cols-[minmax(0,1fr)_320px] ${className}`}
    >
      <div className="min-w-0 p-7 sm:p-11">{children}</div>
      <div className="relative flex min-w-0 flex-col justify-center border-t border-dashed border-panel-foreground/40 p-7 sm:p-10 lg:border-l lg:border-t-0">
        <span aria-hidden="true" className={`${NOTCH} -left-[18px] -top-[18px]`} />
        <span aria-hidden="true" className={`${NOTCH} -right-[18px] -top-[18px] lg:-bottom-[18px] lg:-left-[18px] lg:right-auto lg:top-auto`} />
        {stub}
      </div>
    </section>
  );
}
