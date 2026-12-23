import type { ReactNode } from 'react';

interface StatProps {
  label: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  className?: string;
}

export default function Stat({ label, value, unit, hint, icon, className = '' }: StatProps) {
  return (
    <div className={`min-w-0 ${className}`}>
      <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
        {icon}
        {label}
      </p>
      <p className="mt-1 text-foreground">
        <span className="font-serif text-[28px] leading-tight">{value}</span>
        {unit && <span className="ml-1.5 text-[13px] text-muted-foreground">{unit}</span>}
      </p>
      {hint && <p className="mt-1 text-[13px] text-muted-foreground">{hint}</p>}
    </div>
  );
}
