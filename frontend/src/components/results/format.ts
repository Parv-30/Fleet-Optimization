// Readable text for the values and ids in a run.
import {
  DEFAULT_ROUTE_PORTS,
  FLEET_CATALOG,
  FUEL_LABELS,
  OBJECTIVE_META,
  VESSEL_TYPE_LABELS,
  type ObjectiveKey,
  type OptimizationCandidate,
  type OptimizationRequest,
} from '../../types';

export function number(value: number, digits = 0): string {
  return value.toLocaleString('en-US', { maximumFractionDigits: digits });
}

/** The value alone, at the precision shown everywhere on the page. */
export function formatObjective(key: ObjectiveKey, value: number): string {
  if (key === 'operating_cost') return number(value);
  if (key === 'fuel_consumption' || key === 'lifecycle_ghg') return number(value, value < 100 ? 1 : 0);
  return value.toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
}

/** Unit to print after a value; empty for the 0-1 indexes. */
export function unitOf(key: ObjectiveKey): string {
  const { unit } = OBJECTIVE_META[key];
  return unit === '0-1 index' ? '' : unit;
}

export function withUnit(key: ObjectiveKey, value: number): string {
  return `${formatObjective(key, value)} ${unitOf(key)}`.trim();
}

export function speedText(knots: number): string {
  return `${number(knots, 1)}\u00a0kn`;
}

export function fuelText(candidate: OptimizationCandidate): string {
  return FUEL_LABELS[candidate.fuel] ?? candidate.fuel;
}

/** "CNT-MEGA-01" -> "Mega container ship"; unknown ids are shown as they are. */
export function vesselName(id: string): string {
  const vessel = FLEET_CATALOG.find((v) => v.vessel_id === id);
  if (!vessel) return id;
  const size = id.split('-')[1]?.toLowerCase() ?? '';
  const name = `${size} ${VESSEL_TYPE_LABELS[vessel.vessel_type].toLowerCase()}`.trim();
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function vesselCapacity(id: string): string | null {
  const vessel = FLEET_CATALOG.find((v) => v.vessel_id === id);
  return vessel ? `${number(vessel.capacity_tonnes)} t capacity` : null;
}

const ROUTE_ID = /^ROUTE-([^-]+)-([^-]+?)(?:-(\d+))?$/;

/** A port code from a route id as its port's name, if it is a known one. */
function portName(code: string): string {
  return DEFAULT_ROUTE_PORTS.find((name) => name.slice(0, 3).toUpperCase() === code) ?? code;
}

/** The origin-destination pair an option sails, as a grouping key and a label. */
export function voyageOf(id: string): { key: string; label: string } {
  const match = ROUTE_ID.exec(id);
  if (!match) return { key: id, label: id };
  const [, from, to] = match;
  return { key: `${from}-${to}`, label: `${portName(from)} → ${portName(to)}` };
}

/**
 * "Mumbai → Rotterdam via Suez Canal". Runs saved before options carried `via`
 * fall back to the requested waterway, then to the id's route number.
 */
export function routeName(candidate: OptimizationCandidate, request: OptimizationRequest): string {
  const { origin, destination, route_via: requested } = request.constraints ?? {};
  const ports = origin && destination ? `${origin} → ${destination}` : voyageOf(candidate.route).label;
  const via = candidate.via || requested;
  if (via) return `${ports} via ${via}`;
  const option = ROUTE_ID.exec(candidate.route)?.[3];
  return option === undefined ? ports : `${ports}, route ${Number(option) + 1}`;
}

export function voyageHours(candidate: OptimizationCandidate): number | null {
  return candidate.prediction?.voyage_time ?? null;
}

export function durationText(hours: number | null): string {
  if (hours === null) return 'Not recorded';
  return `${number(hours)} h (${number(hours / 24, 1)} days)`;
}

export function dateText(time: number | string): string {
  return new Date(time).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export interface Arrival {
  time: number;
  onTime: boolean;
  /** e.g. "On time, 2.1 days to spare" */
  verdict: string;
}

/**
 * Arrival if the ship left when the run was made. Null when the request had no
 * deadline or the option has no voyage time.
 */
export function arrivalFor(
  candidate: OptimizationCandidate,
  request: OptimizationRequest,
  createdAt: string
): Arrival | null {
  const deadline = Date.parse(request.constraints?.delivery_deadline ?? '');
  const hours = voyageHours(candidate);
  if (Number.isNaN(deadline) || hours === null) return null;
  const time = Date.parse(createdAt) + hours * 3_600_000;
  if (Number.isNaN(time)) return null;
  const margin = Math.abs(deadline - time) / 3_600_000;
  const gap = margin < 48 ? `${number(margin)} h` : `${number(margin / 24, 1)} days`;
  const onTime = time <= deadline;
  return { time, onTime, verdict: onTime ? `On time, ${gap} to spare` : `Late by ${gap}` };
}
