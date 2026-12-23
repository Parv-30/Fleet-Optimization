import type { Port } from '../../types';
import Button from '../ui/Button';
import { Field, Group } from './Field';
import { errorClass, hintClass, selectClass } from './fieldClasses';

interface Props {
  ports: Port[];
  portsError: string;
  onRetryPorts: () => void;
  origin: string;
  destination: string;
  onOriginChange: (origin: string) => void;
  onDestinationChange: (destination: string) => void;
}

export default function RouteFields({
  ports,
  portsError,
  onRetryPorts,
  origin,
  destination,
  onOriginChange,
  onDestinationChange,
}: Props) {
  const portSelect = (label: string, value: string, onChange: (v: string) => void, empty: string) => (
    <Field label={label}>
      {(id) => (
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={selectClass}>
          <option value="">{empty}</option>
          {ports.map((p) => (
            <option key={p.name} value={p.name}>
              {p.name}, {p.country}
            </option>
          ))}
        </select>
      )}
    </Field>
  );

  return (
    <Group title="Route" hideTitle>
      <div className="grid grid-cols-1 gap-7 sm:grid-cols-2">
        {portSelect('From', origin, onOriginChange, 'Any origin')}
        {portSelect('To', destination, onDestinationChange, 'Any destination')}
      </div>

      {portsError && (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p className={errorClass}>{portsError}</p>
          <Button variant="secondary" size="sm" onClick={onRetryPorts}>
            Retry
          </Button>
        </div>
      )}

      {!(origin && destination) && (
        <p className={hintClass}>Choose both ports to plan that voyage. Otherwise major trade routes are searched.</p>
      )}
    </Group>
  );
}
