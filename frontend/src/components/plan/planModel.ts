// Pure logic for the Plan form: what gets sent, what gets searched, what blocks a run.
import {
  FLEET_CATALOG,
  FUEL_LABELS,
  FUEL_TYPES,
  VESSEL_TYPE_LABELS,
  type FleetVessel,
  type FuelType,
  type OptimizationConstraints,
  type OptimizationRequest,
  type VesselType,
} from '../../types';

export type VesselMode = 'open' | 'type' | 'exact';
export type SpeedMode = 'open' | 'exact' | 'range';

export const SPEED_MIN = 8;
export const SPEED_MAX = 24;
// Knots, either direction. Like the speed range, what the model was trained on.
export const CURRENT_LIMIT = 3;
// Backend limits on the run settings.
export const MAX_ITERATIONS = 200;
export const MAX_SWARM_SIZE = 100;
export const DEFAULT_CARGO_TONNES = '30000';

export interface WeatherValues {
  wind: string;
  wave: string;
  temperature: string;
  current: string;
}

export interface PlanFields {
  vesselMode: VesselMode;
  vesselId: string;
  vesselType: VesselType;
  cargoTonnes: string;
  speedMode: SpeedMode;
  speedExact: string;
  speedMin: string;
  speedMax: string;
  fuels: ReadonlySet<FuelType>;
  weatherOverride: boolean;
  deadline: string; // datetime-local value
  iterations: string;
  swarmSize: string;
  seed: string;
}

export const INITIAL_FIELDS: PlanFields = {
  vesselMode: 'open',
  vesselId: '',
  vesselType: 'container',
  cargoTonnes: DEFAULT_CARGO_TONNES,
  speedMode: 'open',
  speedExact: '',
  speedMin: '',
  speedMax: '',
  fuels: new Set(FUEL_TYPES),
  weatherOverride: false,
  deadline: '',
  iterations: '20',
  swarmSize: '15',
  seed: '',
};

export interface RouteChoice {
  origin: string;
  destination: string;
  /** `via` of a route the user picked among two or more options. */
  pickedVia?: string;
  /** Number of route options found for this port pair. */
  optionCount: number;
}

const clampInt = (value: string, max: number) => Math.min(Math.max(Math.round(Number(value)) || 1, 1), max);

export function buildRequest(fields: PlanFields, route: RouteChoice, weather: WeatherValues): OptimizationRequest {
  const constraints: OptimizationConstraints = {};

  if (fields.vesselMode === 'exact' && fields.vesselId) constraints.vessel_id = fields.vesselId;
  else if (fields.vesselMode === 'type') constraints.vessel_type = fields.vesselType;

  // route_via is only sent for a specific pick; "compare both" omits it.
  if (route.origin) constraints.origin = route.origin;
  if (route.destination) constraints.destination = route.destination;
  if (route.pickedVia) constraints.route_via = route.pickedVia;

  if (fields.cargoTonnes) constraints.cargo_tonnes = Number(fields.cargoTonnes);

  if (fields.speedMode === 'exact' && fields.speedExact) {
    constraints.speed_knots = Number(fields.speedExact);
  } else if (fields.speedMode === 'range') {
    if (fields.speedMin) constraints.speed_min_knots = Number(fields.speedMin);
    if (fields.speedMax) constraints.speed_max_knots = Number(fields.speedMax);
  }

  if (fields.fuels.size > 0 && fields.fuels.size < FUEL_TYPES.length) {
    constraints.allowed_fuels = Array.from(fields.fuels);
  }

  if (fields.weatherOverride) {
    if (weather.wind) constraints.wind_speed = Number(weather.wind);
    if (weather.wave) constraints.wave_height = Number(weather.wave);
    if (weather.temperature) constraints.temperature = Number(weather.temperature);
    if (weather.current) constraints.current_speed = Number(weather.current);
  }

  if (fields.deadline) constraints.delivery_deadline = new Date(fields.deadline).toISOString();

  return {
    iterations: clampInt(fields.iterations, MAX_ITERATIONS),
    swarm_size: clampInt(fields.swarmSize, MAX_SWARM_SIZE),
    seed: fields.seed === '' ? null : Number(fields.seed),
    constraints: Object.keys(constraints).length > 0 ? constraints : null,
  };
}

/** Vessels the vessel choice allows, before the cargo filter. */
function chosenVessels(fields: PlanFields): FleetVessel[] {
  if (fields.vesselMode === 'exact' && fields.vesselId) {
    return FLEET_CATALOG.filter((v) => v.vessel_id === fields.vesselId);
  }
  if (fields.vesselMode === 'type') return FLEET_CATALOG.filter((v) => v.vessel_type === fields.vesselType);
  return FLEET_CATALOG;
}

const largest = (vessels: FleetVessel[]) => Math.max(...vessels.map((v) => v.capacity_tonnes));
const tonnes = (value: number) => `${value.toLocaleString('en-US')} t`;

/** Why no vessel in the current choice can carry the cargo, or '' if one can. */
export function capacityProblem(fields: PlanFields): string {
  const cargo = Number(fields.cargoTonnes);
  const vessels = chosenVessels(fields);
  const max = largest(vessels);
  if (!(cargo > max)) return '';
  if (fields.vesselMode === 'exact' && fields.vesselId) {
    return `${fields.vesselId} carries at most ${tonnes(max)}, less than your ${tonnes(cargo)} of cargo.`;
  }
  if (fields.vesselMode === 'type') {
    const type = VESSEL_TYPE_LABELS[fields.vesselType].toLowerCase();
    return `The largest ${type} carries ${tonnes(max)}, less than your ${tonnes(cargo)} of cargo.`;
  }
  return `The largest vessel in the fleet carries ${tonnes(max)}, less than your ${tonnes(cargo)} of cargo.`;
}

/** Why the chosen speed cannot be searched, or ''. */
export function speedProblem(fields: PlanFields): string {
  const entered =
    fields.speedMode === 'exact'
      ? [fields.speedExact]
      : fields.speedMode === 'range'
        ? [fields.speedMin, fields.speedMax]
        : [];
  if (entered.some((v) => v !== '' && !(Number(v) >= SPEED_MIN && Number(v) <= SPEED_MAX))) {
    return `Speed must be between ${SPEED_MIN} and ${SPEED_MAX} knots.`;
  }
  const { speedMode, speedMin, speedMax } = fields;
  if (speedMode === 'range' && speedMin && speedMax && Number(speedMin) > Number(speedMax)) {
    return 'Minimum speed is above maximum speed.';
  }
  return '';
}

/** Why the manual current cannot be used, or ''. */
export function currentProblem(fields: PlanFields, weather: WeatherValues): string {
  if (!fields.weatherOverride || !(Math.abs(Number(weather.current)) > CURRENT_LIMIT)) return '';
  return `Current must be between -${CURRENT_LIMIT} and +${CURRENT_LIMIT} knots.`;
}

export function blockingProblem(fields: PlanFields, weather: WeatherValues): string {
  if (fields.fuels.size === 0) return 'Select at least one fuel.';
  return capacityProblem(fields) || speedProblem(fields) || currentProblem(fields, weather);
}

/** One line describing what a run will search. */
export function searchSummary(fields: PlanFields, route: RouteChoice): string {
  const parts: string[] = [];

  if (route.origin && route.destination) {
    const via = route.pickedVia
      ? ` via ${route.pickedVia}`
      : route.optionCount > 1
        ? ` (${route.optionCount} routes)`
        : '';
    parts.push(`${route.origin} → ${route.destination}${via}`);
  } else {
    parts.push('Any route');
  }

  const cargo = Number(fields.cargoTonnes) || 0;
  const able = chosenVessels(fields).filter((v) => v.capacity_tonnes >= cargo).length;
  const vesselCount = `${able} vessel${able === 1 ? '' : 's'}`;
  if (fields.vesselMode === 'exact' && fields.vesselId) parts.push(fields.vesselId);
  else if (fields.vesselMode === 'type') parts.push(`${VESSEL_TYPE_LABELS[fields.vesselType]} (${vesselCount})`);
  else parts.push(vesselCount);

  parts.push(fields.cargoTonnes ? tonnes(Number(fields.cargoTonnes)) : 'no cargo figure');

  if (fields.speedMode === 'exact' && fields.speedExact) parts.push(`${fields.speedExact} kn`);
  else if (fields.speedMode === 'range' && (fields.speedMin || fields.speedMax)) {
    parts.push(`${fields.speedMin || SPEED_MIN}–${fields.speedMax || SPEED_MAX} kn`);
  } else parts.push(`${SPEED_MIN}–${SPEED_MAX} kn`);

  if (fields.fuels.size === FUEL_TYPES.length) parts.push('all fuels');
  else if (fields.fuels.size <= 2) parts.push(Array.from(fields.fuels, (f) => FUEL_LABELS[f]).join(' or ') || 'no fuel');
  else parts.push(`${fields.fuels.size} fuels`);

  if (fields.weatherOverride) parts.push('your weather');
  if (fields.deadline) parts.push('with deadline');

  return parts.join(' · ');
}
