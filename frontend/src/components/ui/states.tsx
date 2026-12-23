import { AlertTriangle, Inbox, Loader2, RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';
import Button from './Button';

interface StateBoxProps {
  icon: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  role?: 'status' | 'alert';
  className?: string;
}

function StateBox({ icon, title, children, action, role, className = 'border-border bg-card' }: StateBoxProps) {
  return (
    <div role={role} className={`flex flex-col items-center gap-2 rounded-xl border p-8 text-center ${className}`}>
      {icon}
      <h2 className="text-sm font-bold text-foreground">{title}</h2>
      {children && <div className="max-w-md text-sm text-muted-foreground">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  children,
  action,
  icon,
}: {
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <StateBox
      icon={<span className="text-muted-foreground">{icon ?? <Inbox size={28} aria-hidden="true" />}</span>}
      title={title}
      action={action}
      className="border-dashed border-border bg-card"
    >
      {children}
    </StateBox>
  );
}

export function ErrorState({ title, message, onRetry }: { title: ReactNode; message: ReactNode; onRetry?: () => void }) {
  return (
    <StateBox
      role="alert"
      icon={<AlertTriangle size={28} className="text-destructive" aria-hidden="true" />}
      title={title}
      action={
        onRetry && (
          <Button variant="secondary" onClick={onRetry} icon={<RotateCcw size={16} aria-hidden="true" />}>
            Retry
          </Button>
        )
      }
      className="border-destructive/40 bg-destructive/10"
    >
      {message}
    </StateBox>
  );
}

export function LoadingState({ title, hint }: { title: ReactNode; hint?: ReactNode }) {
  return (
    <StateBox
      role="status"
      icon={<Loader2 size={28} className="animate-spin text-accent" aria-hidden="true" />}
      title={title}
    >
      {hint}
    </StateBox>
  );
}
