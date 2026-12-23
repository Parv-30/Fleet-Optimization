import { FUEL_LABELS, FUEL_TYPES, type FuelType } from '../../types';
import { choiceClass, choiceGroupClass } from '../ui/choiceClass';
import SegmentedControl from '../ui/SegmentedControl';
import { Field, Group } from './Field';
import { errorClass, hintClass, inputClass } from './fieldClasses';
import { SPEED_MAX, SPEED_MIN, speedProblem, type PlanFields, type SpeedMode } from './planModel';

interface Props {
  fields: PlanFields;
  update: (patch: Partial<PlanFields>) => void;
}

/** Speed, fuel and delivery deadline. */
export default function SailingFields({ fields, update }: Props) {
  const toggleFuel = (fuel: FuelType) => {
    const fuels = new Set(fields.fuels);
    if (!fuels.delete(fuel)) fuels.add(fuel);
    update({ fuels });
  };

  const problem = speedProblem(fields);

  const speedInput = (label: string, key: 'speedExact' | 'speedMin' | 'speedMax', placeholder: number) => (
    <Field label={label}>
      {(id) => (
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={0}
          aria-invalid={problem !== ''}
          step="any"
          placeholder={`${placeholder}`}
          value={fields[key]}
          onChange={(e) => update({ [key]: e.target.value })}
          className={`font-data ${inputClass}`}
        />
      )}
    </Field>
  );

  return (
    <>
      <Group title="Speed">
        <SegmentedControl<SpeedMode>
          label="Speed choice"
          value={fields.speedMode}
          onChange={(speedMode) => update({ speedMode })}
          options={[
            { value: 'open', label: `Any (${SPEED_MIN}–${SPEED_MAX} kn)` },
            { value: 'exact', label: 'Exact' },
            { value: 'range', label: 'Range' },
          ]}
        />
        {fields.speedMode === 'exact' && speedInput('Speed (knots)', 'speedExact', 16)}
        {fields.speedMode === 'range' && (
          <div className="grid grid-cols-2 gap-7">
            {speedInput('Minimum (knots)', 'speedMin', SPEED_MIN)}
            {speedInput('Maximum (knots)', 'speedMax', SPEED_MAX)}
          </div>
        )}
        {problem && (
          <p role="alert" className={errorClass}>
            {problem}
          </p>
        )}
      </Group>

      <Group title="Fuels allowed">
        <div className={choiceGroupClass}>
          {FUEL_TYPES.map((fuel) => (
            <label key={fuel} className="relative cursor-pointer">
              <input
                type="checkbox"
                checked={fields.fuels.has(fuel)}
                onChange={() => toggleFuel(fuel)}
                className="peer sr-only"
              />
              <span className={choiceClass}>{FUEL_LABELS[fuel]}</span>
            </label>
          ))}
        </div>
        {fields.fuels.size === 0 && (
          <p role="alert" className={errorClass}>
            Select at least one fuel.
          </p>
        )}
      </Group>

      <Group title="Delivery deadline" hideTitle>
        <Field label="Arrive by (optional)">
          {(id) => (
            <input
              id={id}
              type="datetime-local"
              value={fields.deadline}
              onChange={(e) => update({ deadline: e.target.value })}
              // Focus sits on the inner date parts, so style it from the field.
              className={`${inputClass} focus-within:!outline focus-within:!outline-2 focus-within:!outline-offset-4 focus-within:!outline-ring`}
            />
          )}
        </Field>
        <p className={hintClass}>Plans predicted to arrive later than this are scored as less reliable.</p>
      </Group>
    </>
  );
}
