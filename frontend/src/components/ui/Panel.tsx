import { useId, type ReactNode } from 'react';

interface PanelProps {
  title?: ReactNode;
  description?: ReactNode;
  /** Controls shown at the right of the panel header. */
  actions?: ReactNode;
  /** Set false for edge-to-edge content such as tables or the globe. */
  padded?: boolean;
  className?: string;
  children: ReactNode;
}

export default function Panel({ title, description, actions, padded = true, className = '', children }: PanelProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={title ? titleId : undefined}
      className={`min-w-0 border border-border bg-card text-card-foreground ${className}`}
    >
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-foreground px-5 py-5 sm:px-8">
          <div className="min-w-0">
            {title && (
              <h2 id={titleId} className="text-2xl text-foreground">
                {title}
              </h2>
            )}
            {description && <p className="mt-1 text-[13px] text-muted-foreground">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
        </div>
      )}
      <div className={padded ? 'p-5 sm:p-8' : ''}>{children}</div>
    </section>
  );
}
