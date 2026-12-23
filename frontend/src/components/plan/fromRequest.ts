// Turns a saved run's request back into what the Plan form shows.
import { FUEL_TYPES, type OptimizationRequest } from '../../types';
import { INITIAL_FIELDS, type PlanFields, type WeatherValues } from './planModel';

export interface PlanPrefill {
  fields: PlanFields;
  /** Weather fields as typed. Empty when the run did not override weather. */
  weather: Partial<WeatherValues>;
  origin: string;
  destination: string;
  /** `via` of the specific route the run was limited to. */
  via?: string;
}

export const BLANK_PLAN: PlanPrefill = { fields: INITIAL_FIELDS, weather: {}, origin: '', destination: '' };

const text = (value: number | null | undefined) => (value == null ? '' : String(value));

/** ISO time to the local "YYYY-MM-DDTHH:mm" a datetime-local input takes. */
function localInput(iso: string | null | undefined): string {
  const date = new Date(iso ?? '');
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function fromRequest(request: OptimizationRequest): PlanPrefill {
  const c = request.constraints ?? {};
  const range = c.speed_min_knots != null || c.speed_max_knots != null;
  const weather: WeatherValues = {
    wind: text(c.wind_speed),
    wave: text(c.wave_height),
    temperature: text(c.temperature),
    current: text(c.current_speed),
  };
  const override = Object.values(weather).some((v) => v !== '');

  return {
    fields: {
      vesselMode: c.vessel_id ? 'exact' : c.vessel_type ? 'type' : 'open',
      vesselId: c.vessel_id ?? '',
      vesselType: c.vessel_type ?? INITIAL_FIELDS.vesselType,
      // A run sent without cargo was deliberately blank.
      cargoTonnes: text(c.cargo_tonnes),
      speedMode: c.speed_knots != null ? 'exact' : range ? 'range' : 'open',
      speedExact: text(c.speed_knots),
      speedMin: text(c.speed_min_knots),
      speedMax: text(c.speed_max_knots),
      fuels: new Set(c.allowed_fuels ?? FUEL_TYPES),
      weatherOverride: override,
      deadline: localInput(c.delivery_deadline),
      iterations: text(request.iterations) || INITIAL_FIELDS.iterations,
      swarmSize: text(request.swarm_size) || INITIAL_FIELDS.swarmSize,
      seed: text(request.seed),
    },
    weather: override ? weather : {},
    origin: c.origin ?? '',
    destination: c.destination ?? '',
    via: c.route_via ?? undefined,
  };
}
