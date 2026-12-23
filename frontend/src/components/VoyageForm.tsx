import { Loader2, Play, ChevronDown, Ship, Route as RouteIcon, Package, Gauge, Fuel as FuelIcon, CloudSun, CalendarClock, Settings2, AlertTriangle } from 'lucide-react';
import { type FormEvent, useEffect, useId, useMemo, useState } from 'react';
import { getWeather, ApiError } from '../api';
import WeatherChart from './WeatherChart';
import {
  FLEET_CATALOG,
  FUEL_LABELS,
  FUEL_TYPES,
  VESSEL_TYPES,
  VESSEL_TYPE_LABELS,
  type FuelType,
  type OptimizationConstraints,
  type OptimizationRequest,
  type Port,
  type RouteOption,
  type VesselType,
  type WeatherSample,
} from '../types';

// DESIGN DECISION: progressive top-to-bottom reveal, one full-width step at
// a time, not a paginated wizard.
//
// Earlier feedback rejected a step-by-step wizard in favor of scanning
// everything at once. Later feedback asked for the opposite of "here's all
// 7 boxes at once": "it should open form wise first u will choose route
// then vessel ... after selecting it wont vanish it will start to go up and
// our screen will go down". A further pass then asked for each field group
// to be its OWN full-width row (not grouped 3-at-a-time), in this exact
// order: "route ... then vessel will come with all 3 option ... route will
// take the whole horizontal space full width ... vessel will come same full
// horizontal space followd by cargo then speed the by fuel the we will set
// deadline same full hz space follwed by weather". So the order is Route ->
// Vessel -> Cargo -> Speed -> Fuel -> Deadline -> Weather, each its own
// full-width step. Advanced (QPSO knobs) isn't named in that list; it's
// placed as a final step after Weather, right before the submit bar --  it
// was already the most de-emphasized, collapsed-by-default section, so
// treating it as "one more optional dial after the named ones" fits the
// existing hierarchy without inventing a new place for it.
//
// Critically this is still NOT a wizard: nothing that has been shown is
// ever hidden again once revealed (no pagination, no vanishing steps, no
// forced single-active-step) -- the page simply grows taller top to bottom,
// which is what "screen will go down" describes.
//
// Implementation: STAGE_ORDER lists every step key in reveal order; a
// single `stageIndex` ratchet (never decreases) tracks how far the user has
// progressed, and `hasSeenStage(key)` checks whether that step's index is
// <= stageIndex. This generalizes the old 3-flag (hasSeenVessel/hasSeenRefine/
// hasSeenOptional) pattern to 8 ordered steps without 8 separate booleans +
// 8 separate cascading useEffects.
//
// Reveal stages, each gated only on the stage before it and never re-hidden:
//   1. Route     -- visible immediately, no gating.
//   2. Vessel    -- revealed once origin AND destination are both set (a
//                    resolved route) -- the cleanest signal for "route has
//                    been chosen", matching a globe click just as well as
//                    the dropdowns.
//   3. Cargo     -- revealed as soon as Vessel is revealed (Vessel itself
//                    needs no further interaction to "count").
//   4. Speed     -- revealed as soon as Cargo is revealed.
//   5. Fuel      -- revealed as soon as Speed is revealed.
//   6. Deadline  -- revealed as soon as Fuel is revealed.
//   7. Weather   -- revealed as soon as Deadline is revealed.
//   8. Advanced + Run Optimization -- revealed as soon as Weather is revealed.

interface VoyageFormProps {
  onRun: (request: OptimizationRequest) => void;
  isLoading: boolean;
  // Recharts needs an explicit theme flag for WeatherChart -- see the THEME
  // comment in WeatherChart.tsx.
  isDark?: boolean;
  // Route state is lifted to the parent (VoyageSetup) so the globe and this
  // form share one source of truth instead of each fetching/holding its own
  // copy -- see VoyageSetup.tsx for the two-way sync wiring.
  ports: Port[];
  portsError: string;
  origin: string;
  destination: string;
  onOriginChange: (origin: string) => void;
  onDestinationChange: (destination: string) => void;
  routeOptions: RouteOption[];
  routeLoading: boolean;
  routeError: string;
  selectedRouteIdx: number | 'either';
  onSelectedRouteIdxChange: (idx: number | 'either') => void;
  // The Port Map/globe, rendered by VoyageSetup.tsx. Per the requested
  // "route will take the whole horizontal space ... [then] vessel will
  // come same full horizontal space" layout, the globe now accompanies
  // ONLY the Route step (side-by-side on wide screens), rather than
  // sitting in a permanent sticky column for the whole page -- every
  // step after Route is a plain full-width row with no side column.
  // Passed as a slot (not owned by this component) so PortGlobe's own
  // data wiring/state stays entirely in VoyageSetup.tsx, unchanged.
  routePanel?: React.ReactNode;
}

type VesselMode = 'open' | 'type' | 'exact';
type SpeedMode = 'open' | 'exact' | 'range';

const SPEED_MIN = 8;
const SPEED_MAX = 24;
// Backend limits on the run settings.
const MAX_ITERATIONS = 200;
const MAX_SWARM_SIZE = 100;

const clampInt = (value: number, max: number) => Math.min(Math.max(Math.round(value) || 1, 1), max);

// DESIGN DECISION: two visual tiers instead of one repeated card style.
//
// The user's complaint was that the old page read as "messy" -- 7 boxes,
// each with identical chrome (same border weight, same uppercase label
// size, same padding), stacked with no sense of what mattered most. That's
// not a content problem, it's a hierarchy problem: Vessel/Route/Cargo/Speed/
// Fuel are the fields someone touches on every run; Weather/Deadline/
// Advanced are optional refinements already hidden behind a disclosure.
// Rather than fight that collapsible pattern, this leans into it: 'primary'
// tone gets a bolder heading, a visible accent-tinted icon chip and a solid
// card surface; 'secondary' tone (used for the three collapsible sections)
// gets a quieter, flatter treatment -- muted background instead of a card
// border, smaller heading -- so the eye lands on the fields that matter
// first and treats the rest as exactly what they are: optional dials.
function Card({
  title,
  icon,
  subtitle,
  children,
  defaultOpen = true,
  collapsible = false,
  tone = 'primary',
}: {
  title: string;
  icon: React.ReactNode;
  subtitle?: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
  collapsible?: boolean;
  tone?: 'primary' | 'secondary';
}) {
  const [open, setOpen] = useState(defaultOpen);
  const headingId = useId();
  const bodyId = useId();

  if (tone === 'secondary') {
    return (
      <section
        aria-labelledby={headingId}
        className="rounded-xl border border-border/70 bg-muted/40 p-5 transition-colors duration-200 sm:p-6"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 text-muted-foreground" aria-hidden="true">
              {icon}
            </span>
            <div>
              <h3 id={headingId} className="text-base font-bold tracking-tight text-foreground">
                {title}
              </h3>
              {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
            </div>
          </div>
          {collapsible && (
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              aria-controls={bodyId}
              className="flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:bg-card hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {open ? 'Hide' : 'Show'}
              <ChevronDown
                size={15}
                aria-hidden="true"
                className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
              />
            </button>
          )}
        </div>
        {open && (
          <div id={bodyId} className="mt-5">
            {children}
          </div>
        )}
      </section>
    );
  }

  return (
    <section
      aria-labelledby={headingId}
      className="rounded-xl border border-border bg-card p-6 shadow-sm transition-all duration-200 sm:p-8 lg:p-10"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-4 sm:gap-5">
          <span
            className="mt-0.5 flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent sm:h-16 sm:w-16"
            aria-hidden="true"
          >
            {icon}
          </span>
          <div>
            <h3 id={headingId} className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
              {title}
            </h3>
            {subtitle && <p className="mt-1.5 text-base text-muted-foreground sm:text-lg">{subtitle}</p>}
          </div>
        </div>
        {collapsible && (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls={bodyId}
            className="flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          >
            {open ? 'Hide' : 'Show'}
            <ChevronDown
              size={15}
              aria-hidden="true"
              className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
            />
          </button>
        )}
      </div>
      {open && (
        <div id={bodyId} className="mt-7">
          {children}
        </div>
      )}
    </section>
  );
}

// Progressive-reveal wrapper: mounts its children with a fade/slide-in the
// first time `show` flips true, and (optionally) gently scrolls itself into
// view when that happens. This is state-driven reveal -- new DOM appearing
// because a gating condition became true -- which is a different trigger
// from useScrollReveal's IntersectionObserver-driven "existing DOM animates
// as the user scrolls past it" (used on Home.tsx for a static hero page).
// Re-using that hook here would mean observing a fully-visible-on-mount
// element, which never crosses the viewport threshold the way a scroll
// reveal expects -- a plain mount-time CSS transition keyed on `show` is
// the more direct fit for "new section becomes reachable". `prefers-reduced-
// motion` is respected via the `motion-reduce:` Tailwind variant, which
// disables the transition/transform entirely for users who've asked for it.
function Reveal({ show, scrollIntoView = true, children }: { show: boolean; scrollIntoView?: boolean; children: React.ReactNode }) {
  const [entered, setEntered] = useState(false);
  const ref = useMemo(() => ({ current: null as HTMLDivElement | null }), []);

  useEffect(() => {
    if (!show) return;
    // Defer to the next frame so the initial (opacity-0/translated) state
    // actually paints before we animate to the resting state.
    const raf = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(raf);
  }, [show]);

  useEffect(() => {
    if (!show || !scrollIntoView || !ref.current) return;
    const el = ref.current;
    const raf = requestAnimationFrame(() => {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    return () => cancelAnimationFrame(raf);
    // Only run once, the moment this section first becomes visible.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show]);

  if (!show) return null;

  return (
    <div
      ref={(node) => {
        ref.current = node;
      }}
      className={`transition-all duration-500 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
        entered ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
      }`}
    >
      {children}
    </div>
  );
}

// Type scale bumped again here: every step is now a full-width row (no
// longer sharing width with a permanent sticky globe column), so there's
// meaningfully more horizontal room per field and the prior scale started
// to look sparse rather than intentional. Labels/inputs grow one notch;
// see Card's own title/icon-chip sizing below for the matching section-
// level bump.
const fieldLabelClass = 'text-lg font-bold text-foreground';
const helperClass = 'text-sm text-muted-foreground sm:text-base';
const inputClass =
  'rounded-lg border border-border bg-background px-4 py-3 font-data text-lg text-foreground transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-60';
const selectClass =
  'cursor-pointer rounded-lg border border-border bg-background px-4 py-3 text-lg text-foreground transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-60';

export default function VoyageForm({
  onRun,
  isLoading,
  isDark = false,
  ports,
  portsError,
  origin,
  destination,
  onOriginChange,
  onDestinationChange,
  routeOptions,
  routeLoading,
  routeError,
  selectedRouteIdx,
  onSelectedRouteIdxChange,
  routePanel,
}: VoyageFormProps) {
  // --- Vessel ---
  const [vesselMode, setVesselMode] = useState<VesselMode>('open');
  const [vesselId, setVesselId] = useState<string>('');
  const [vesselType, setVesselType] = useState<VesselType>('container');

  // --- Cargo ---
  const [cargoTonnes, setCargoTonnes] = useState<string>('');

  // --- Speed ---
  const [speedMode, setSpeedMode] = useState<SpeedMode>('open');
  const [speedExact, setSpeedExact] = useState<string>('');
  const [speedMin, setSpeedMin] = useState<string>('');
  const [speedMax, setSpeedMax] = useState<string>('');

  // --- Fuel ---
  const [selectedFuels, setSelectedFuels] = useState<Set<FuelType>>(new Set(FUEL_TYPES));

  // --- Weather ---
  const [weatherOverride, setWeatherOverride] = useState(false);
  // What the user typed into the override fields; null = untouched, in which
  // case the field shows the live average for the current route.
  const [typedWind, setWindSpeed] = useState<string | null>(null);
  const [typedWave, setWaveHeight] = useState<string | null>(null);
  const [typedTemperature, setTemperature] = useState<string | null>(null);
  const [typedCurrent, setCurrentSpeed] = useState<string | null>(null);
  // Last weather response, tagged with the route it was fetched for.
  const [weatherResult, setWeatherResult] = useState<{ key: string; samples: WeatherSample[]; error: string }>({
    key: '',
    samples: [],
    error: '',
  });

  // The specifically picked route option, if any. routeOptions/selectedRouteIdx
  // can still belong to the previous port pair while the new one is loading,
  // so only an option matching the current ports counts.
  const pickedOption =
    selectedRouteIdx !== 'either' && routeOptions.length >= 2 ? routeOptions[selectedRouteIdx] : undefined;
  const pickedVia =
    pickedOption?.origin === origin && pickedOption.destination === destination ? pickedOption.via : undefined;

  const weatherKey = origin && destination ? JSON.stringify([origin, destination, pickedVia ?? null]) : '';
  const weatherIsCurrent = weatherKey !== '' && weatherResult.key === weatherKey;
  const weatherLoading = weatherKey !== '' && !weatherIsCurrent;
  const weatherError = weatherIsCurrent ? weatherResult.error : '';
  const weatherSamples = useMemo(
    () => (weatherIsCurrent ? weatherResult.samples : []),
    [weatherIsCurrent, weatherResult]
  );

  // --- Deadline ---
  const [deadline, setDeadline] = useState<string>('');

  // --- Advanced (QPSO) ---
  const [iterations, setIterations] = useState<number>(20);
  const [swarmSize, setSwarmSize] = useState<number>(15);
  const [seed, setSeed] = useState<number | null>(null);

  // --- Progressive reveal (see DESIGN DECISION comment at top of file) ---
  // STAGE_ORDER is the full reveal sequence; `stageIndex` is a one-way
  // ratchet (only ever increases) tracking the furthest stage reached, so
  // once a stage has been shown it stays shown even if the user later
  // clears an earlier field (e.g. clearing destination after Vessel
  // appeared does NOT hide Vessel again).
  const STAGE_ORDER = [
    'route',
    'vessel',
    'cargo',
    'speed',
    'fuel',
    'deadline',
    'weather',
    'advanced',
  ] as const;
  type StageKey = (typeof STAGE_ORDER)[number];

  const routeResolved = origin !== '' && destination !== '';
  const [stageIndex, setStageIndex] = useState(0); // 0 = only "route" shown

  const hasSeenStage = (key: StageKey) => stageIndex >= STAGE_ORDER.indexOf(key);

  // Advance past 'route' the moment origin+destination are both set.
  useEffect(() => {
    if (routeResolved) setStageIndex((i) => Math.max(i, STAGE_ORDER.indexOf('vessel')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeResolved]);

  // Every later stage needs no further interaction to "count" once its
  // predecessor is shown -- Vessel/Cargo/Speed/Fuel/Deadline/Weather are
  // each immediately usable the instant they appear, so each one cascades
  // straight into revealing the next. This still animates one row at a
  // time (each Reveal below has its own mount-triggered transition), it
  // just doesn't require any *additional* user interaction to progress
  // past Vessel once a route is resolved.
  //
  // IMPORTANT: this cascade must only run AFTER Vessel has first been
  // reached (stageIndex >= vessel) -- otherwise it fires unconditionally
  // on mount (stageIndex starts at 0, which is < 'advanced') and races
  // itself up to 'advanced' before the user has picked a route at all,
  // defeating the entire gated reveal. The `>= vessel` guard is what keeps
  // Cargo/Speed/Fuel/Deadline/Weather/Advanced hidden until a route (and
  // therefore Vessel) has actually been reached at least once.
  useEffect(() => {
    if (stageIndex >= STAGE_ORDER.indexOf('vessel') && stageIndex < STAGE_ORDER.indexOf('advanced')) {
      setStageIndex((i) => Math.min(i + 1, STAGE_ORDER.indexOf('advanced')));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stageIndex]);

  const vesselIdSelectId = useId();
  const vesselTypeSelectId = useId();
  const originId = useId();
  const destinationId = useId();
  const cargoId = useId();
  const speedExactId = useId();
  const speedMinId = useId();
  const speedMaxId = useId();
  const windId = useId();
  const waveId = useId();
  const tempId = useId();
  const currentId = useId();
  const deadlineId = useId();
  const iterationsId = useId();
  const swarmId = useId();
  const seedId = useId();

  // When both origin and destination are chosen, fetch real live weather
  // sampled along the route (current conditions + 5-day forecast per
  // waypoint), for the picked route option if there is one. This hits
  // Open-Meteo through 2 network hops, so it can take a few seconds -- the
  // Weather card shows a loading state meanwhile.
  useEffect(() => {
    if (!weatherKey) return;
    const controller = new AbortController();
    getWeather(origin, destination, controller.signal, pickedVia)
      .then((samples) => setWeatherResult({ key: weatherKey, samples, error: '' }))
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setWeatherResult({
          key: weatherKey,
          samples: [],
          error: err instanceof ApiError ? err.message : 'Could not load live weather for this route.',
        });
      });
    return () => controller.abort();
  }, [weatherKey, origin, destination, pickedVia]);

  // Representative summary across all sampled waypoints along the route:
  // simple averages for current conditions, and a per-day average across
  // waypoints for the 5-day forecast (each sample already covers the same
  // 5 upcoming dates).
  const weatherSummary = useMemo(() => {
    const usable = weatherSamples.filter((s) => !s.error);
    const samples = usable.length > 0 ? usable : weatherSamples;
    if (samples.length === 0) return null;

    const avg = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

    const current = {
      temperature: avg(samples.map((s) => s.current.temperature)),
      wind_speed: avg(samples.map((s) => s.current.wind_speed)),
      wave_height: avg(samples.map((s) => s.current.wave_height)),
      current_speed: avg(samples.map((s) => s.current.current_speed)),
    };

    const dayCount = Math.max(...samples.map((s) => s.forecast.length), 0);
    const forecast = Array.from({ length: dayCount }, (_, i) => {
      const daySamples = samples.map((s) => s.forecast[i]).filter((d): d is NonNullable<typeof d> => Boolean(d));
      if (daySamples.length === 0) return null;
      return {
        date: daySamples[0].date,
        temp_max: avg(daySamples.map((d) => d.temp_max)),
        temp_min: avg(daySamples.map((d) => d.temp_min)),
        wind_speed_max: avg(daySamples.map((d) => d.wind_speed_max)),
        wave_height_max: avg(daySamples.map((d) => d.wave_height_max)),
      };
    }).filter((d): d is NonNullable<typeof d> => d !== null);

    const anyPointErrored = weatherSamples.some((s) => s.error);

    return { current, forecast, anyPointErrored, pointCount: weatherSamples.length };
  }, [weatherSamples]);

  const windSpeed = typedWind ?? weatherSummary?.current.wind_speed.toFixed(1) ?? '';
  const waveHeight = typedWave ?? weatherSummary?.current.wave_height.toFixed(1) ?? '';
  const temperature = typedTemperature ?? weatherSummary?.current.temperature.toFixed(1) ?? '';
  const currentSpeed = typedCurrent ?? weatherSummary?.current.current_speed.toFixed(1) ?? '';

  const toggleFuel = (fuel: FuelType) => {
    setSelectedFuels((prev) => {
      const next = new Set(prev);
      if (next.has(fuel)) next.delete(fuel);
      else next.add(fuel);
      return next;
    });
  };

  const allFuelsSelected = selectedFuels.size === FUEL_TYPES.length;
  const noFuelsSelected = selectedFuels.size === 0;

  const constraintsSummary = useMemo(() => {
    const parts: string[] = [];
    if (vesselMode === 'exact' && vesselId) parts.push(`vessel ${vesselId}`);
    else if (vesselMode === 'type') parts.push(`vessel type ${VESSEL_TYPE_LABELS[vesselType]}`);
    if (origin || destination) parts.push(`${origin || 'any origin'} → ${destination || 'any destination'}`);
    if (cargoTonnes) parts.push(`${cargoTonnes} t cargo`);
    if (speedMode === 'exact' && speedExact) parts.push(`${speedExact} kn`);
    else if (speedMode === 'range' && (speedMin || speedMax)) parts.push(`${speedMin || SPEED_MIN}-${speedMax || SPEED_MAX} kn`);
    if (!allFuelsSelected) parts.push(`${selectedFuels.size} fuel${selectedFuels.size === 1 ? '' : 's'}`);
    if (weatherOverride) parts.push('manual weather');
    if (deadline) parts.push('deadline set');
    return parts.length > 0 ? parts.join(' · ') : 'fully open — optimizer explores everything';
  }, [
    vesselMode,
    vesselId,
    vesselType,
    origin,
    destination,
    cargoTonnes,
    speedMode,
    speedExact,
    speedMin,
    speedMax,
    allFuelsSelected,
    selectedFuels.size,
    weatherOverride,
    deadline,
  ]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();

    const constraints: OptimizationConstraints = {};

    if (vesselMode === 'exact' && vesselId) {
      constraints.vessel_id = vesselId;
    } else if (vesselMode === 'type') {
      constraints.vessel_type = vesselType;
    }

    // Origin+destination narrow QPSO to the 1-2 real options for that pair.
    // A specific pick between two options (e.g. "Suez only, not Cape") is
    // additionally sent as route_via, matching that RouteOption's `via`;
    // "let optimizer choose" omits it. RouteOption carries no route_id, so
    // OptimizationConstraints.route_id is not used here.
    if (origin) constraints.origin = origin;
    if (destination) constraints.destination = destination;

    if (pickedVia) constraints.route_via = pickedVia;

    if (cargoTonnes) constraints.cargo_tonnes = Number(cargoTonnes);

    if (speedMode === 'exact' && speedExact) {
      constraints.speed_knots = Number(speedExact);
    } else if (speedMode === 'range') {
      if (speedMin) constraints.speed_min_knots = Number(speedMin);
      if (speedMax) constraints.speed_max_knots = Number(speedMax);
    }

    if (!allFuelsSelected && !noFuelsSelected) {
      constraints.allowed_fuels = Array.from(selectedFuels);
    }

    if (weatherOverride) {
      if (windSpeed) constraints.wind_speed = Number(windSpeed);
      if (waveHeight) constraints.wave_height = Number(waveHeight);
      if (temperature) constraints.temperature = Number(temperature);
      if (currentSpeed) constraints.current_speed = Number(currentSpeed);
    }

    if (deadline) {
      constraints.delivery_deadline = new Date(deadline).toISOString();
    }

    const hasConstraints = Object.keys(constraints).length > 0;

    onRun({
      iterations: clampInt(iterations, MAX_ITERATIONS),
      swarm_size: clampInt(swarmSize, MAX_SWARM_SIZE),
      seed,
      constraints: hasConstraints ? constraints : null,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-10">
      {/* Stage 1: Route -- first thing the user acts on ("first u will
          choose route then vessel"), visible immediately with no gating.
          Paired side-by-side with the globe (routePanel, rendered by
          VoyageSetup.tsx) on wide screens -- this is the ONLY step that
          shares its row with the globe; every step after this is a plain
          full-width row with no side column, and the globe itself stays
          visible here rather than disappearing once a route is picked. */}
      <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-start">
        <div className="flex flex-col gap-4">
          <Card
            title="Route"
            icon={<RouteIcon size={22} />}
            subtitle="Leave blank to explore major global trade routes."
          >
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <label htmlFor={originId} className={fieldLabelClass}>
                    Origin <span className="font-normal text-muted-foreground">(optional)</span>
                  </label>
                  <select
                    id={originId}
                    value={origin}
                    onChange={(e) => onOriginChange(e.target.value)}
                    className={selectClass}
                  >
                    <option value="">Any origin</option>
                    {ports.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.name}, {p.country}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-2">
                  <label htmlFor={destinationId} className={fieldLabelClass}>
                    Destination <span className="font-normal text-muted-foreground">(optional)</span>
                  </label>
                  <select
                    id={destinationId}
                    value={destination}
                    onChange={(e) => onDestinationChange(e.target.value)}
                    className={selectClass}
                  >
                    <option value="">Any destination</option>
                    {ports.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.name}, {p.country}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {portsError && <p className="text-sm text-destructive">{portsError}</p>}

              {!origin && !destination && (
                <p className={helperClass}>
                  Leave blank to explore major global trade routes (the optimizer's default route universe).
                </p>
              )}

              {(origin || destination) && !(origin && destination) && (
                <p className={helperClass}>Pick both an origin and a destination to see real route options.</p>
              )}

              {origin && destination && (
                <div className="flex flex-col gap-2.5">
                  {routeLoading && (
                    <p className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                      Computing real route options for {origin} → {destination}…
                    </p>
                  )}
                  {routeError && <p className="text-sm text-destructive">{routeError}</p>}
                  {!routeLoading && !routeError && routeOptions.length > 0 && (
                    <div role="radiogroup" aria-label="Route option" className="flex flex-col gap-2.5">
                      {routeOptions.length > 1 && (
                        <button
                          type="button"
                          role="radio"
                          aria-checked={selectedRouteIdx === 'either'}
                          onClick={() => onSelectedRouteIdxChange('either')}
                          className={`cursor-pointer rounded-lg border px-4 py-3 text-left text-sm transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-ring ${
                            selectedRouteIdx === 'either'
                              ? 'border-primary bg-primary/10 text-foreground'
                              : 'border-border bg-background text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          <span className="font-semibold">Let optimizer choose between these</span>
                          <span className="block font-normal">QPSO evaluates both and picks per-candidate.</span>
                        </button>
                      )}
                      {routeOptions.map((opt, idx) => (
                        <button
                          key={`${opt.origin}-${opt.destination}-${idx}`}
                          type="button"
                          role="radio"
                          aria-checked={selectedRouteIdx === idx}
                          onClick={() => onSelectedRouteIdxChange(idx)}
                          className={`cursor-pointer rounded-lg border px-4 py-3 text-left text-sm transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-ring ${
                            selectedRouteIdx === idx
                              ? 'border-primary bg-primary/10 text-foreground'
                              : 'border-border bg-background text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          <span className="font-semibold text-foreground">
                            Route {idx + 1}: via {opt.via}
                          </span>
                          <span className="block font-data font-normal">
                            {opt.distance_km.toLocaleString(undefined, { maximumFractionDigits: 0 })} km
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </Card>

          {/* Fills the otherwise-empty space before Vessel/etc. reveal -- a
              quiet preview of what's coming, not new interactive surface, so
              the very first paint of the page doesn't read as unfinished. This
              is purely descriptive filler; it never gates or changes the
              reveal sequence itself and disappears once Vessel has revealed. */}
          {!hasSeenStage('vessel') && (
            <div className="flex flex-col gap-4 rounded-xl border border-dashed border-border/70 p-5 sm:p-6">
              <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                What's next
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {[
                  { icon: <Ship size={20} />, label: 'Vessel', desc: 'Pin a hull or class, or leave it open.' },
                  { icon: <Package size={20} />, label: 'Cargo, speed & fuel', desc: 'Narrow the load, pace and fuel mix.' },
                  { icon: <CloudSun size={20} />, label: 'Deadline & weather', desc: 'Live weather, delivery deadline, algorithm tuning.' },
                ].map((step) => (
                  <div key={step.label} className="flex items-start gap-3">
                    <span
                      className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
                      aria-hidden="true"
                    >
                      {step.icon}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-foreground">{step.label}</p>
                      <p className="mt-0.5 text-sm text-muted-foreground">{step.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
              <p className={helperClass}>
                Pick an origin and destination above (or click two ports on the map) to unlock these.
              </p>
            </div>
          )}
        </div>

        {routePanel && <div className="flex flex-col gap-2 xl:sticky xl:top-20">{routePanel}</div>}
      </div>

      {/* Stage 2: Vessel -- revealed once origin AND destination are both
          set (routeResolved), i.e. once the user has "chosen route", per
          the requested "first u will choose route then vessel" order.
          Full-width row, same as every step from here on. Route above
          never disappears; this simply appears below it. */}
      <Reveal show={hasSeenStage('vessel')}>
        <div className="flex flex-col gap-4">
          <Card title="Vessel" icon={<Ship size={22} />} subtitle="Pin an exact hull, narrow by class, or leave fully open.">
            <fieldset className="flex flex-col gap-3">
              <legend className="sr-only">Vessel constraint mode</legend>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Vessel constraint mode">
                {(
                  [
                    ['open', 'Let optimizer choose (explore all)'],
                    ['type', 'Narrow by vessel type'],
                    ['exact', 'Pin exact vessel'],
                  ] as [VesselMode, string][]
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    role="radio"
                    aria-checked={vesselMode === mode}
                    onClick={() => setVesselMode(mode)}
                    className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-ring ${
                      vesselMode === mode
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {vesselMode === 'type' && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={vesselTypeSelectId} className={fieldLabelClass}>
                    Vessel type
                  </label>
                  <select
                    id={vesselTypeSelectId}
                    value={vesselType}
                    onChange={(e) => setVesselType(e.target.value as VesselType)}
                    className={selectClass}
                  >
                    {VESSEL_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {VESSEL_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                  <p className={helperClass}>
                    QPSO searches every fleet vessel of this class; it still picks which one.
                  </p>
                </div>
              )}

              {vesselMode === 'exact' && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={vesselIdSelectId} className={fieldLabelClass}>
                    Vessel
                  </label>
                  <select
                    id={vesselIdSelectId}
                    value={vesselId}
                    onChange={(e) => setVesselId(e.target.value)}
                    className={selectClass}
                  >
                    <option value="">Select a vessel…</option>
                    {FLEET_CATALOG.map((v) => (
                      <option key={v.vessel_id} value={v.vessel_id}>
                        {v.vessel_id} — {VESSEL_TYPE_LABELS[v.vessel_type]} ({v.capacity_tonnes.toLocaleString()} t)
                      </option>
                    ))}
                  </select>
                  <p className={helperClass}>Every candidate in this run will use exactly this hull.</p>
                </div>
              )}

              {vesselMode === 'open' && (
                <p className={helperClass}>No vessel constraint — QPSO searches the full fleet catalog.</p>
              )}
            </fieldset>
          </Card>
        </div>
      </Reveal>

      {/* Stage 3: Cargo -- its own full-width row now (previously grouped
          with Speed/Fuel in one 3-up grid); revealed once Vessel has been
          shown, per the requested order "vessel ... followd by cargo". */}
      <Reveal show={hasSeenStage('cargo')}>
        <div className="flex flex-col gap-4">
          <Card title="Cargo" icon={<Package size={22} />} subtitle="Optional — narrows nothing in the search, directly sets the assumed load.">
            <div className="flex flex-col gap-2 sm:max-w-md">
              <label htmlFor={cargoId} className={fieldLabelClass}>
                Cargo tonnage <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <input
                id={cargoId}
                type="number"
                min={0}
                step={100}
                placeholder="e.g. 25000"
                value={cargoTonnes}
                onChange={(e) => setCargoTonnes(e.target.value)}
                className={inputClass}
              />
              <p className={helperClass}>
                Leave blank to use a default utilization assumption for whichever vessel is chosen.
              </p>
            </div>
          </Card>
        </div>
      </Reveal>

      {/* Stage 4: Speed -- full-width row, revealed once Cargo has been
          shown ("then speed"). Radio row can now spread across the full
          width instead of wrapping in a cramped third-of-the-page column. */}
      <Reveal show={hasSeenStage('speed')}>
        <div className="flex flex-col gap-4">
          <Card title="Speed" icon={<Gauge size={22} />} subtitle="Exact speed, a range, or let the optimizer decide (8-24 knots).">
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap gap-3" role="radiogroup" aria-label="Speed constraint mode">
                {(
                  [
                    ['open', `Let optimizer choose (${SPEED_MIN}-${SPEED_MAX} kn)`],
                    ['exact', 'Exact speed'],
                    ['range', 'Speed range'],
                  ] as [SpeedMode, string][]
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    role="radio"
                    aria-checked={speedMode === mode}
                    onClick={() => setSpeedMode(mode)}
                    className={`cursor-pointer rounded-lg border px-4 py-2 text-sm font-semibold transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-ring ${
                      speedMode === mode
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {speedMode === 'exact' && (
                <div className="flex flex-col gap-2 sm:max-w-xs">
                  <label htmlFor={speedExactId} className={fieldLabelClass}>
                    Speed (knots)
                  </label>
                  <input
                    id={speedExactId}
                    type="number"
                    min={0.1}
                    step={0.1}
                    placeholder="e.g. 18"
                    value={speedExact}
                    onChange={(e) => setSpeedExact(e.target.value)}
                    className={inputClass}
                  />
                </div>
              )}

              {speedMode === 'range' && (
                <div className="grid grid-cols-2 gap-4 sm:max-w-md">
                  <div className="flex flex-col gap-2">
                    <label htmlFor={speedMinId} className={fieldLabelClass}>
                      Min (kn)
                    </label>
                    <input
                      id={speedMinId}
                      type="number"
                      min={0.1}
                      step={0.1}
                      placeholder={`${SPEED_MIN}`}
                      value={speedMin}
                      onChange={(e) => setSpeedMin(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <label htmlFor={speedMaxId} className={fieldLabelClass}>
                      Max (kn)
                    </label>
                    <input
                      id={speedMaxId}
                      type="number"
                      min={0.1}
                      step={0.1}
                      placeholder={`${SPEED_MAX}`}
                      value={speedMax}
                      onChange={(e) => setSpeedMax(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>
              )}
            </div>
          </Card>
        </div>
      </Reveal>

      {/* Stage 5: Fuel -- full-width row, revealed once Speed has been
          shown ("the by fuel"). The fuel-type toggle grid now spreads
          across the full row (up to 6 columns) instead of wrapping to 2-3
          per line in what used to be a third of the page width. */}
      <Reveal show={hasSeenStage('fuel')}>
        <div className="flex flex-col gap-4">
          <Card title="Fuel" icon={<FuelIcon size={22} />} subtitle="Defaults to all — narrow to the fuel types you want considered.">
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {FUEL_TYPES.map((fuel) => {
                  const active = selectedFuels.has(fuel);
                  return (
                    <button
                      key={fuel}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleFuel(fuel)}
                      className={`cursor-pointer rounded-lg border px-4 py-3.5 text-sm font-semibold transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-ring ${
                        active
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-background text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {FUEL_LABELS[fuel]}
                    </button>
                  );
                })}
              </div>
              {noFuelsSelected && (
                <p className="text-sm text-destructive">
                  Select at least one fuel type (or leave all selected to stay unconstrained).
                </p>
              )}
              {allFuelsSelected && <p className={helperClass}>All fuel types selected — unconstrained, optimizer chooses.</p>}
            </div>
          </Card>
        </div>
      </Reveal>

      {/* Stage 6: Deadline -- full-width row, revealed once Fuel has been
          shown ("we will set deadline"). Deadline now comes BEFORE Weather,
          matching the user's explicit ordering, a change from the previous
          layout where Weather+Deadline were an unordered pair. No longer
          collapsible-by-default/secondary-toned: every step in this
          sequence is now a full "here it is" row, not a demoted optional
          aside, since the whole page communicates optionality through the
          reveal sequence itself rather than through card tone anymore. */}
      <Reveal show={hasSeenStage('deadline')}>
        <div className="flex flex-col gap-4">
          <Card title="Delivery Deadline" icon={<CalendarClock size={22} />} subtitle="Optional operational constraint.">
            <div className="flex flex-col gap-2 sm:max-w-sm">
              <label htmlFor={deadlineId} className={fieldLabelClass}>
                Deadline <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <input
                id={deadlineId}
                type="datetime-local"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className={inputClass}
              />
              <p className={helperClass}>
                If a candidate's predicted arrival would miss this deadline, its reliability score is penalized.
                Leave blank to skip schedule-risk scoring entirely.
              </p>
            </div>
          </Card>
        </div>
      </Reveal>

      {/* Stage 7: Weather -- full-width row, revealed once Deadline has been
          shown ("follwed by weather"). The chart card below is restyled to
          match ParetoChart.tsx's outer chart-card chrome (bg-card, border,
          p-3.5/p-4 padding scale, xs uppercase section label) and its
          CustomTooltip's visual conventions -- see WeatherChart.tsx. */}
      <Reveal show={hasSeenStage('weather')}>
        <div className="flex flex-col gap-4">
          <Card
            title="Weather"
            icon={<CloudSun size={22} />}
            subtitle={
              origin && destination
                ? 'Live conditions sampled along the real route, from Open-Meteo.'
                : 'Select both origin and destination to see live weather along the route.'
            }
          >
            <div className="flex flex-col gap-4">
              {!(origin && destination) && (
                <p className={helperClass}>
                  Select both origin and destination in the Route section above to fetch live current
                  conditions and a 5-day forecast sampled along that route. Until then, the optimizer falls
                  back to a fixed "typical moderate conditions" placeholder for all four weather fields.
                </p>
              )}

              {origin && destination && weatherLoading && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                  Fetching live weather along {origin} → {destination}… this calls Open-Meteo and can take a
                  few seconds.
                </p>
              )}

              {origin && destination && !weatherLoading && weatherError && (
                <p className="flex items-center gap-2 text-sm text-destructive">
                  <AlertTriangle size={14} aria-hidden="true" />
                  {weatherError}
                </p>
              )}

              {origin && destination && !weatherLoading && !weatherError && weatherSamples.length > 0 && (
                <div className="flex flex-col gap-2">
                  <WeatherChart samples={weatherSamples} isDark={isDark} />
                  <p className={helperClass}>
                    {weatherSamples.length} waypoint{weatherSamples.length === 1 ? '' : 's'} sampled along the
                    route, in travel order.
                    {weatherSamples.some((s) => s.error) &&
                      ' Some waypoints could not be reached and are using documented fallback values.'}
                  </p>
                </div>
              )}

              <label className="flex cursor-pointer items-center gap-2.5 text-base font-semibold text-foreground">
                <input
                  type="checkbox"
                  checked={weatherOverride}
                  onChange={(e) => setWeatherOverride(e.target.checked)}
                  className="h-4 w-4 cursor-pointer rounded border-border accent-primary focus:outline-none focus:ring-2 focus:ring-ring"
                />
                Override weather manually
              </label>
              {!weatherOverride && (
                <p className={helperClass}>
                  {origin && destination && weatherSummary
                    ? 'The optimizer will use live weather fetched fresh along the route at run time. Check the box above to pin exact values instead.'
                    : 'Uses a fixed "typical moderate conditions" placeholder when no route is set — the optimizer fetches live weather automatically once origin and destination are both given.'}
                </p>
              )}
              {weatherOverride && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="flex flex-col gap-2">
                    <label htmlFor={windId} className={fieldLabelClass}>
                      Wind speed (m/s)
                    </label>
                    <input
                      id={windId}
                      type="number"
                      min={0}
                      step={0.1}
                      value={windSpeed}
                      onChange={(e) => setWindSpeed(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <label htmlFor={waveId} className={fieldLabelClass}>
                      Wave height (m)
                    </label>
                    <input
                      id={waveId}
                      type="number"
                      min={0}
                      step={0.1}
                      value={waveHeight}
                      onChange={(e) => setWaveHeight(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <label htmlFor={tempId} className={fieldLabelClass}>
                      Temperature (°C)
                    </label>
                    <input
                      id={tempId}
                      type="number"
                      step={0.1}
                      value={temperature}
                      onChange={(e) => setTemperature(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <label htmlFor={currentId} className={fieldLabelClass}>
                      Current speed (kn, signed)
                    </label>
                    <input
                      id={currentId}
                      type="number"
                      step={0.1}
                      value={currentSpeed}
                      onChange={(e) => setCurrentSpeed(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>
              )}
              {weatherOverride && weatherSummary && (
                <p className={helperClass}>
                  Prefilled from the live route average above — edit any field to pin an exact value instead.
                </p>
              )}
            </div>
          </Card>
        </div>
      </Reveal>

      {/* Stage 8: Advanced (QPSO algorithm knobs) -- not named in the
          user's explicit reveal-order list ("route ... vessel ... cargo
          ... speed ... fuel ... deadline ... weather"), so placed as the
          final step after Weather, right before the submit bar. It stays
          collapsed-by-default and secondary-toned (unlike the steps above)
          since it's implementation detail for the optimizer, not a voyage
          input -- the one section that's still genuinely optional-feeling
          even after being revealed. Revealed once Weather has been shown. */}
      <Reveal show={hasSeenStage('advanced')}>
        <div className="flex flex-col gap-4">
          <Card
            title="Advanced: Algorithm Parameters"
            icon={<Settings2 size={22} />}
            subtitle="QPSO's own search knobs — implementation detail, not a voyage input."
            defaultOpen={false}
            collapsible
            tone="secondary"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap">
              <div className="flex min-w-[160px] flex-1 flex-col gap-2">
                <label htmlFor={iterationsId} className={fieldLabelClass}>
                  Iterations
                </label>
                <input
                  id={iterationsId}
                  type="number"
                  min={1}
                  max={MAX_ITERATIONS}
                  value={iterations}
                  onChange={(e) => setIterations(Math.min(Number(e.target.value), MAX_ITERATIONS))}
                  className={inputClass}
                />
              </div>
              <div className="flex min-w-[160px] flex-1 flex-col gap-2">
                <label htmlFor={swarmId} className={fieldLabelClass}>
                  Swarm size
                </label>
                <input
                  id={swarmId}
                  type="number"
                  min={1}
                  max={MAX_SWARM_SIZE}
                  value={swarmSize}
                  onChange={(e) => setSwarmSize(Math.min(Number(e.target.value), MAX_SWARM_SIZE))}
                  className={inputClass}
                />
              </div>
              <div className="flex min-w-[160px] flex-1 flex-col gap-2">
                <label htmlFor={seedId} className={fieldLabelClass}>
                  Seed <span className="font-normal text-muted-foreground">(optional)</span>
                </label>
                <input
                  id={seedId}
                  type="number"
                  placeholder="random"
                  value={seed ?? ''}
                  onChange={(e) => setSeed(e.target.value === '' ? null : Number(e.target.value))}
                  className={inputClass}
                />
              </div>
            </div>
          </Card>
        </div>
      </Reveal>

      {/* Summary + submit -- deliberately the most solid, elevated surface
          on the page (brand-navy fill) so it reads as the page's clear
          destination after scanning through every step, not another
          bordered white card blending into the rest. Revealed alongside
          Advanced (same gating flag) as the flow's final stage. */}
      <Reveal show={hasSeenStage('advanced')} scrollIntoView={false}>
      <div className="flex flex-col gap-4 rounded-xl bg-brand-navy p-5 shadow-lg sm:flex-row sm:items-center sm:justify-between sm:p-7">
        <p className="text-sm text-white/70">
          <span className="font-semibold text-white">Constraints:</span> {constraintsSummary}
        </p>
        <button
          type="submit"
          disabled={isLoading || noFuelsSelected}
          className="flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-7 py-3.5 text-lg font-semibold text-white shadow-sm transition-all duration-200 hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-brand-navy disabled:cursor-not-allowed disabled:opacity-60 sm:min-w-[220px]"
        >
          {isLoading ? (
            <>
              <Loader2 size={20} className="animate-spin" aria-hidden="true" />
              Optimizing…
            </>
          ) : (
            <>
              <Play size={20} aria-hidden="true" />
              Run Optimization
            </>
          )}
        </button>
      </div>
      </Reveal>
    </form>
  );
}
