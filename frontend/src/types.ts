// Types matching the Q-Fleet AI gateway API surface.
// See /api/optimize (POST), /api/ports (GET), /api/routes (GET) and /health
// (GET) on the gateway service. Kept in lockstep with
// services/common/schemas.py (OptimizationConstraints, OptimizationCandidate)
// and data-service's app/routing.py (RouteOption) / app/port_catalog.py (Port).

// NOTE on shore power ("cold ironing"): services/common/schemas.py's
// FuelType enum also has a SHORE_POWER = "shore_power" member (a berthed
// vessel plugging into the port grid instead of running its own engines for
// auxiliary/hotel load), added to satisfy the SIH26138 problem statement's
// explicit "...and shore power solutions" requirement. It is intentionally
// NOT listed in FuelType/FUEL_TYPES/FUEL_LABELS/FUEL_COLORS below, because
// every one of those is used ONLY to drive the QPSO propulsion-fuel search
// (the Fuel card's "narrow to these fuel types" multi-select sends
// OptimizationConstraints.allowed_fuels, and OptimizationCandidate.fuel is
// always the propulsion fuel a scored candidate voyage used) -- and shore
// power cannot propel a voyage the way HFO/diesel/LNG/methanol/hydrogen/
// ammonia can (a ship only draws it while stationary at an equipped berth).
// optimization-service/app/qpso.py's `_FUEL_TYPES` correspondingly excludes
// FuelType.SHORE_POWER from the actual QPSO search space, so offering it
// here would render a selectable option that silently does nothing when
// checked. See qpso.py's `_FUEL_TYPES` comment for the full reasoning, and
// emission_factors.py for where shore power IS fully modeled (a real,
// IEA-cited grid-average CO2e factor) for a fuel-type -> emissions
// calculation -- there is just no UI surface calling that calculation
// directly today (only the QPSO pipeline this file's types serve).
export type FuelType =
  | 'hfo'
  | 'diesel'
  | 'lng'
  | 'methanol'
  | 'hydrogen'
  | 'ammonia';

export const FUEL_TYPES: FuelType[] = ['hfo', 'diesel', 'lng', 'methanol', 'hydrogen', 'ammonia'];

export const FUEL_LABELS: Record<FuelType, string> = {
  hfo: 'Heavy Fuel Oil (HFO)',
  diesel: 'Marine Diesel',
  lng: 'LNG',
  methanol: 'Methanol',
  hydrogen: 'Hydrogen',
  ammonia: 'Ammonia',
};

export type VesselType =
  | 'container'
  | 'bulk_carrier'
  | 'tanker'
  | 'ro_ro'
  | 'general_cargo';

export const VESSEL_TYPES: VesselType[] = [
  'container',
  'bulk_carrier',
  'tanker',
  'ro_ro',
  'general_cargo',
];

export const VESSEL_TYPE_LABELS: Record<VesselType, string> = {
  container: 'Container Ship',
  bulk_carrier: 'Bulk Carrier',
  tanker: 'Tanker',
  ro_ro: 'Ro-Ro',
  general_cargo: 'General Cargo',
};

// --- Fleet catalog (mirrors optimization-service/app/fleet_catalog.py) ----
// Hand-mirrored rather than fetched at runtime: there is no GET endpoint
// exposing FLEET_CATALOG today, and the task calls for offering these exact
// 10 vessels by name in a dropdown. If a /api/fleet endpoint is added later
// this can be swapped for a fetch with no consumer-facing change.
export interface FleetVessel {
  vessel_id: string;
  vessel_type: VesselType;
  capacity_tonnes: number;
}

export const FLEET_CATALOG: FleetVessel[] = [
  { vessel_id: 'CNT-COMPACT-01', vessel_type: 'container', capacity_tonnes: 40000 },
  { vessel_id: 'CNT-MEGA-01', vessel_type: 'container', capacity_tonnes: 200000 },
  { vessel_id: 'BULK-COMPACT-01', vessel_type: 'bulk_carrier', capacity_tonnes: 60000 },
  { vessel_id: 'BULK-MEGA-01', vessel_type: 'bulk_carrier', capacity_tonnes: 350000 },
  { vessel_id: 'TANK-COMPACT-01', vessel_type: 'tanker', capacity_tonnes: 60000 },
  { vessel_id: 'TANK-MEGA-01', vessel_type: 'tanker', capacity_tonnes: 280000 },
  { vessel_id: 'RORO-COMPACT-01', vessel_type: 'ro_ro', capacity_tonnes: 15000 },
  { vessel_id: 'RORO-STANDARD-01', vessel_type: 'ro_ro', capacity_tonnes: 55000 },
  { vessel_id: 'GC-COMPACT-01', vessel_type: 'general_cargo', capacity_tonnes: 8000 },
  { vessel_id: 'GC-STANDARD-01', vessel_type: 'general_cargo', capacity_tonnes: 30000 },
];

// Ports of the default route pairs (fleet_catalog.py's _DEFAULT_ROUTE_PAIRS),
// used to name route ids when a request had no origin and destination.
export const DEFAULT_ROUTE_PORTS = [
  'Mumbai',
  'Rotterdam',
  'Shanghai',
  'Los Angeles',
  'Singapore',
  'Dubai',
  'Santos',
  'Busan',
  'Vancouver',
  'New York',
  'Felixstowe',
  'Jebel Ali',
];

// --- /api/ports, /api/routes ------------------------------------------------

export interface Port {
  name: string;
  country: string;
  lat: number;
  lon: number;
}

export interface RouteOption {
  origin: string;
  destination: string;
  distance_km: number;
  via: string; // e.g. "Suez Canal, Bab-el-Mandeb Strait" or "Cape of Good Hope"
  // Real sea-lane path this route follows, as [lat, lon] points in travel
  // order (routing.py's RouteOption.path, a tuple of (lat, lon) tuples --
  // JSON-serializes as an array of 2-element arrays). Used to draw the
  // ACTUAL route shape on the globe (PortGlobe's pathsData layer) instead
  // of a straight great-circle arc. Optional/defaults to empty since older
  // hand-built fixtures may omit it.
  path?: [number, number][];
}

// --- /api/weather -------------------------------------------------------
// Mirrors common/schemas.py's CurrentWeather / DailyForecast / WeatherSample.
// One WeatherSample per waypoint sampled along the real computed route
// (see data-service/app/weather.py). `current_speed` (ocean current) has no
// free live source and is a documented constant placeholder even here.

export interface CurrentWeather {
  temperature: number; // degrees Celsius
  wind_speed: number; // m/s
  wave_height: number; // meters
  current_speed: number; // knots, signed -- placeholder, no live source
}

export interface DailyForecast {
  date: string; // ISO 8601 date, e.g. 2026-09-09 (or "unknown" on a per-point fetch error)
  temp_max: number; // degrees Celsius
  temp_min: number; // degrees Celsius
  wind_speed_max: number; // m/s
  wave_height_max: number; // meters
}

export interface WeatherSample {
  lat: number;
  lon: number;
  current: CurrentWeather;
  forecast: DailyForecast[];
  error?: string | null; // set (fallback values held) when Open-Meteo was unreachable for this point
}

// --- Optimization constraints (mirrors common/schemas.py's OptimizationConstraints) ---
// Every field optional; a field left undefined/null means "fully open" for
// QPSO's search on that dimension. See schemas.py's docstring for the full
// hard-filter semantics (pin vs. narrow vs. open) this UI is built against.
export interface OptimizationConstraints {
  // Vessel
  vessel_id?: string | null;
  vessel_type?: VesselType | null;

  // Route
  origin?: string | null;
  destination?: string | null;
  route_id?: string | null;
  route_via?: string | null; // matches RouteOption.via; restricts the search to that option

  // Cargo
  cargo_tonnes?: number | null;

  // Speed
  speed_knots?: number | null;
  speed_min_knots?: number | null;
  speed_max_knots?: number | null;

  // Fuel
  allowed_fuels?: FuelType[] | null;

  // Weather (placeholder overrides -- see schemas.py's HONESTY NOTE)
  wind_speed?: number | null;
  wave_height?: number | null;
  temperature?: number | null;
  current_speed?: number | null;

  // Operational constraints (optional)
  delivery_deadline?: string | null; // ISO 8601 datetime
}

export interface OptimizationRequest {
  iterations?: number;
  swarm_size?: number;
  seed?: number | null;
  constraints?: OptimizationConstraints | null;
}

export interface PredictionValues {
  fuel_consumption: number;
  operating_cost: number;
  voyage_time: number;
}

export interface EmissionValues {
  lifecycle_ghg: number;
  [key: string]: number;
}

export interface ObjectiveValues {
  fuel_consumption: number;
  operating_cost: number;
  lifecycle_ghg: number;
  reliability: number;
  cargo_satisfaction: number;
  fleet_utilization: number;
}

export interface OptimizationCandidate {
  vessel: string;
  route: string;
  speed: number;
  fuel: FuelType;
  prediction: PredictionValues | null;
  emission: EmissionValues | null;
  objectives: ObjectiveValues;
  via?: string | null; // waterways of the route; absent on runs saved earlier
}

export interface OptimizationResponse {
  pareto_front: OptimizationCandidate[];
}

export interface HealthResponse {
  status: string;
  services: {
    data: 'ok' | 'unreachable' | string;
    prediction: 'ok' | 'unreachable' | string;
    emissions: 'ok' | 'unreachable' | string;
    optimization: 'ok' | 'unreachable' | string;
  };
}

export type ObjectiveKey = keyof ObjectiveValues;

export interface ObjectiveMeta {
  label: string;
  unit: string;
  direction: 'minimize' | 'maximize';
}

export const OBJECTIVE_META: Record<ObjectiveKey, ObjectiveMeta> = {
  fuel_consumption: { label: 'Fuel Consumption', unit: 'tonnes', direction: 'minimize' },
  operating_cost: { label: 'Operating Cost', unit: 'USD', direction: 'minimize' },
  lifecycle_ghg: { label: 'Lifecycle GHG', unit: 'tonnes CO2e', direction: 'minimize' },
  reliability: { label: 'Reliability', unit: '0-1 index', direction: 'maximize' },
  cargo_satisfaction: { label: 'Cargo Satisfaction', unit: '0-1 index', direction: 'maximize' },
  fleet_utilization: { label: 'Fleet Utilization', unit: '0-1 index', direction: 'maximize' },
};

export const OBJECTIVE_KEYS: ObjectiveKey[] = [
  'fuel_consumption',
  'operating_cost',
  'lifecycle_ghg',
  'reliability',
  'cargo_satisfaction',
  'fleet_utilization',
];

// Recharts renders SVG fill/stroke as literal attribute values, not CSS --
// they will not pick up `.dark` class changes on their own. Two explicit
// palettes are kept so ParetoChart can select the active one from the
// isDark flag it receives as a prop. Each set is chosen to clear 4.5:1
// contrast against its own card background (#FFFFFF light / #111A2E dark;
// see design-system/q-fleet-ai/MASTER.md "Dark Mode Palette" for the
// contrast table this was checked against).
export const FUEL_COLORS: Record<FuelType, string> = {
  hfo: '#475569',
  diesel: '#1E40AF',
  lng: '#3B82F6',
  methanol: '#D97706',
  hydrogen: '#059669',
  ammonia: '#7C3AED',
};

export const FUEL_COLORS_DARK: Record<FuelType, string> = {
  hfo: '#94A3B8',
  diesel: '#60A5FA',
  lng: '#38BDF8',
  methanol: '#FBBF24',
  hydrogen: '#34D399',
  ammonia: '#A78BFA',
};

// --- /api/benchmark (mirrors optimization-service's app/benchmark.py /
// app/main.py's BenchmarkRequest/BenchmarkResponse Pydantic models) --------
// SIH problem statement 26138 explicitly lists benchmarking the
// quantum-inspired approach against conventional methods "in terms of
// accuracy, convergence speed, solution quality, and scalability" as a
// deliverable. This section's shapes mirror optimization-service/app/
// benchmark.py's AggregatedMetric / AlgorithmProblemSizeResult dataclasses
// field-for-field (FastAPI serializes dataclasses the same way it serializes
// Pydantic models) -- do not add fields these Python types don't have, and
// do not rename any field, since that would silently break deserialization
// of a real response.

export type BenchmarkAlgorithm = 'qpso_nsga2' | 'pso_nsga2' | 'pso_scalarization';

export const BENCHMARK_ALGORITHM_LABELS: Record<BenchmarkAlgorithm, string> = {
  qpso_nsga2: 'QPSO + NSGA-II (this project)',
  pso_nsga2: 'Classical PSO + NSGA-II',
  pso_scalarization: 'Classical PSO + scalarization',
};

export interface AggregatedMetric {
  mean: number;
  std: number;
}

export interface AlgorithmProblemSizeResult {
  algorithm: BenchmarkAlgorithm;
  problem_size: string; // 'small' | 'medium' | 'large', see benchmark.py's DEFAULT_PROBLEM_SIZES
  swarm_size: number;
  iterations: number;
  seeds_run: number;
  final_scalarized_fitness: AggregatedMetric;
  wall_clock_seconds: AggregatedMetric;
  function_evaluations: number;
  convergence_curve_mean: number[];
  // Populated only for the two Pareto-front-producing algorithms
  // (qpso_nsga2, pso_nsga2); null for pso_scalarization, which has no front
  // -- see benchmark.py's RunMetrics docstring.
  pareto_front_size: AggregatedMetric | null;
  hypervolume: AggregatedMetric | null;
}

export interface BenchmarkRequest {
  thorough?: boolean;
  problem_sizes?: string[] | null;
  seeds?: number[] | null;
}

export interface BenchmarkResponse {
  results: AlgorithmProblemSizeResult[];
}
