import { FUEL_LABELS, VESSEL_TYPE_LABELS, type OptimizationRequest } from '../../types';
import { dateText, number, vesselName } from '../results/format';
import Panel from '../ui/Panel';

function rows(request: OptimizationRequest): [label: string, value: string][] {
  const c = request.constraints ?? {};
  const speed =
    c.speed_knots != null
      ? `${number(c.speed_knots, 1)} kn (fixed)`
      : c.speed_min_knots != null || c.speed_max_knots != null
        ? `${c.speed_min_knots ?? 'any'} to ${c.speed_max_knots ?? 'any'} kn`
        : 'Any';
  const weather = [
    c.wind_speed != null && `wind ${c.wind_speed} m/s`,
    c.wave_height != null && `waves ${c.wave_height} m`,
    c.temperature != null && `temperature ${c.temperature} °C`,
    c.current_speed != null && `current ${c.current_speed} kn`,
  ].filter(Boolean);
  const deadline = Date.parse(c.delivery_deadline ?? '');

  return [
    ['Origin', c.origin || 'Any'],
    ['Destination', c.destination || 'Any'],
    ['Route via', c.route_via || 'Any route'],
    ...(c.route_id ? [['Route id', c.route_id] as [string, string]] : []),
    ['Vessel', c.vessel_id ? vesselName(c.vessel_id) : 'Any'],
    ['Vessel type', c.vessel_type ? VESSEL_TYPE_LABELS[c.vessel_type] : 'Any'],
    ['Cargo', c.cargo_tonnes != null ? `${number(c.cargo_tonnes)} t` : 'Not given'],
    ['Speed', speed],
    ['Fuels', c.allowed_fuels?.length ? c.allowed_fuels.map((f) => FUEL_LABELS[f] ?? f).join(', ') : 'Any'],
    ['Delivery deadline', Number.isNaN(deadline) ? 'None' : dateText(deadline)],
    ['Weather override', weather.length ? weather.join(', ') : 'None'],
  ];
}

/** Everything the run was limited to, and how long it searched. */
export default function Constraints({ request }: { request: OptimizationRequest }) {
  const settings = [
    request.iterations != null && `${request.iterations} iterations`,
    request.swarm_size != null && `swarm size ${request.swarm_size}`,
    request.seed != null && `seed ${request.seed}`,
  ].filter(Boolean);

  return (
    <Panel title="Constraints used for this run" className="report-section">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
        {rows(request).map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="break-words text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
      {settings.length > 0 && <p className="mt-3 text-xs text-muted-foreground">Search settings: {settings.join(', ')}.</p>}
    </Panel>
  );
}
