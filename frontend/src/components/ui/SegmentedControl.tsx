import { useId, type ReactNode } from 'react';
import { choiceClass, choiceGroupClass } from './choiceClass';

interface SegmentedControlProps<T extends string> {
  /** Accessible name of the group (not shown). */
  label: string;
  options: readonly { value: T; label: ReactNode; icon?: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/** A row of mutually exclusive choices. Native radios give arrow-key support. */
export default function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  className = '',
}: SegmentedControlProps<T>) {
  const name = useId();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`${choiceGroupClass} ${className}`}
    >
      {options.map((option) => (
        <label key={option.value} className="cursor-pointer">
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
            className="peer sr-only"
          />
          <span className={choiceClass}>
            {option.icon}
            {option.label}
          </span>
        </label>
      ))}
    </div>
  );
}
