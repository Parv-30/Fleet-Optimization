import { ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import { Field } from './Field';
import { hintClass, inputClass } from './fieldClasses';
import { MAX_ITERATIONS, MAX_SWARM_SIZE, type PlanFields } from './planModel';

interface Props {
  fields: PlanFields;
  update: (patch: Partial<PlanFields>) => void;
}

export default function AdvancedFields({ fields, update }: Props) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const capped = (value: string, max: number) => (Number(value) > max ? `${max}` : value);

  const input = (label: string, key: 'iterations' | 'swarmSize' | 'seed', max?: number) => (
    <Field label={label}>
      {(id) => (
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={max ? 1 : undefined}
          max={max}
          placeholder={key === 'seed' ? 'Random' : undefined}
          value={fields[key]}
          onChange={(e) => update({ [key]: max ? capped(e.target.value, max) : e.target.value })}
          className={`font-data ${inputClass}`}
        />
      )}
    </Field>
  );

  return (
    <div className="border-y border-border">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={bodyId}
        className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-4 text-sm font-medium text-foreground"
      >
        Advanced settings
        <ChevronDown size={16} aria-hidden="true" className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div id={bodyId} className="flex flex-col gap-4 pb-6 pt-2">
          <div className="grid grid-cols-1 items-end gap-7 sm:grid-cols-3">
            {input(`Rounds (1–${MAX_ITERATIONS})`, 'iterations', MAX_ITERATIONS)}
            {input(`Per round (1–${MAX_SWARM_SIZE})`, 'swarmSize', MAX_SWARM_SIZE)}
            {input('Seed', 'seed')}
          </div>
          <p className={hintClass}>
            More rounds and more plans per round search harder but take longer. A seed makes the search repeatable.
          </p>
        </div>
      )}
    </div>
  );
}
