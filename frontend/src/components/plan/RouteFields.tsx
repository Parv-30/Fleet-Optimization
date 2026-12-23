import { Loader2 } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import type { Port } from '../../types';
import Button from '../ui/Button';
import { Field, Group } from './Field';
import { errorClass, hintClass, selectClass } from './fieldClasses';
import type { RouteOptionsState, RouteSelection } from './useRouteOptions';

interface Props {
  ports: Port[];
  portsError: string;
  onRetryPorts: () => void;
  origin: string;
  destination: string;
  onOriginChange: (origin: string) => void;
  onDestinationChange: (destination: string) => void;
  route: RouteOptionsState;
}

export default function RouteFields({
  ports,
  portsError,
  onRetryPorts,
  origin,
  destination,
  onOriginChange,
  onDestinationChange,
  route,
}: Props) {
  const name = useId();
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

  const choice = (value: RouteSelection, title: string, detail: ReactNode) => (
    <label
      key={value}
      className="flex cursor-pointer items-start gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs transition-colors duration-200 hover:bg-muted has-[:checked]:border-accent has-[:checked]:bg-accent/10"
    >
      <input
        type="radio"
        name={name}
        checked={route.selected === value}
        onChange={() => route.select(value)}
        className="mt-0.5 cursor-pointer accent-accent"
      />
      <span className="min-w-0">
        <span className="block font-semibold text-foreground">{title}</span>
        <span className="block text-muted-foreground">{detail}</span>
      </span>
    </label>
  );

  return (
    <Group title="Route">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {portSelect('Origin', origin, onOriginChange, 'Any origin')}
        {portSelect('Destination', destination, onDestinationChange, 'Any destination')}
      </div>

      {portsError && (
        <div role="alert" className="flex flex-wrap items-center gap-2">
          <p className={errorClass}>{portsError}</p>
          <Button variant="secondary" size="sm" onClick={onRetryPorts}>
            Retry
          </Button>
        </div>
      )}

      {!(origin && destination) && (
        <p className={hintClass}>Choose both ports to plan that voyage. Otherwise major trade routes are searched.</p>
      )}

      {route.loading && (
        <p role="status" className={`flex items-center gap-2 ${hintClass}`}>
          <Loader2 size={14} className="animate-spin" aria-hidden="true" />
          Finding routes from {origin} to {destination}…
        </p>
      )}
      {route.error && (
        <p role="alert" className={errorClass}>
          {route.error}
        </p>
      )}
      {route.notice && (
        <p role="status" className={errorClass}>
          {route.notice}
        </p>
      )}
      {route.options.length > 0 && (
        <div role="radiogroup" aria-label="Route option" className="flex flex-col gap-1.5">
          {route.options.length > 1 && choice('either', 'Compare all routes', 'The search picks the route for each plan.')}
          {route.options.map((opt, idx) =>
            choice(
              idx,
              `Via ${opt.via}`,
              <span className="font-data">
                {opt.distance_km.toLocaleString(undefined, { maximumFractionDigits: 0 })} km
              </span>,
            ),
          )}
        </div>
      )}
    </Group>
  );
}
