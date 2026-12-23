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
    <div className="p-4">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={bodyId}
        className="flex w-full cursor-pointer items-center justify-between rounded text-sm font-bold text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Advanced settings
        <ChevronDown size={16} aria-hidden="true" className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div id={bodyId} className="mt-3 flex flex-col gap-2">
          <div className="grid grid-cols-3 gap-2">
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
