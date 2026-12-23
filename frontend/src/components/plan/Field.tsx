import { useId, type ReactNode } from 'react';
import { labelClass } from './fieldClasses';

/** A labelled control. The child receives the id to put on its input. */
export function Field({ label, children }: { label: ReactNode; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {children(id)}
    </div>
  );
}

/** One titled block of the form. */
export function Group({ title, hideTitle = false, children }: { title: string; hideTitle?: boolean; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex min-w-0 flex-col gap-4">
      <h2 id={id} className={hideTitle ? 'sr-only' : `font-sans tracking-normal ${labelClass}`}>
        {title}
      </h2>
      {children}
    </div>
  );
}
