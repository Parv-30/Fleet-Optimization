import { AlertTriangle, RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';
import Button from './Button';
import ShapeMark from './ShapeMark';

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
    <div role={role} className={`flex flex-col items-center gap-4 border px-6 py-14 text-center ${className}`}>
      {icon}
      <h2 className="text-2xl text-foreground">{title}</h2>
      {children && <div className="max-w-md text-sm text-muted-foreground">{children}</div>}
      {action && <div className="mt-3">{action}</div>}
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
      icon={<span className="text-muted-foreground">{icon ?? <ShapeMark shape="quarter" size={32} />}</span>}
      title={title}
      action={action}
      className="border-border bg-card"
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
      className="border-destructive bg-card"
    >
      {message}
    </StateBox>
  );
}

export function LoadingState({ title, hint }: { title: ReactNode; hint?: ReactNode }) {
  return (
    <StateBox
      role="status"
      icon={<ShapeMark shape="half" size={32} className="animate-spin" />}
      title={title}
    >
      {hint}
    </StateBox>
  );
}
