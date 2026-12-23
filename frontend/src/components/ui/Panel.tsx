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
      className={`min-w-0 rounded-xl border border-border bg-card text-card-foreground shadow-sm ${className}`}
    >
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div className="min-w-0">
            {title && (
              <h2 id={titleId} className="text-sm font-bold text-foreground">
                {title}
              </h2>
            )}
            {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={padded ? 'p-4' : ''}>{children}</div>
    </section>
  );
}
