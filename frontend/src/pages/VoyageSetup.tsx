import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Route as RouteIcon } from 'lucide-react';
import VoyageForm from '../components/VoyageForm';
import PortGlobe from '../components/PortGlobe';
import { ApiError, getPorts, getRoutes, runOptimization } from '../api';
import { useDarkMode } from '../useDarkMode';
import type { OptimizationRequest, Port, RouteOption } from '../types';

/**
 * STATE-PASSING DECISION: `useNavigate(path, { state })` + `useLocation().state`
 * on the Results page, rather than a shared context/provider.
 *
 * Reasoning: the only hand-off this app needs is "the request that was just
 * run" and "the response it returned", flowing in one direction (Voyage
 * Setup -> Results) at the moment a run completes. There's no third page
 * that also needs this data, no need to survive a hard refresh on /results,
 * and re-running is handled by navigating back to /voyage-setup and
 * submitting again -- not by mutating shared state in place. router state
 * covers exactly that with zero extra machinery; a context provider would
 * only pay off if more pages needed to read/write this data or if it had to
 * outlive a single navigation, neither of which applies here.
 */
export default function VoyageSetup() {
  const navigate = useNavigate();
  const [isDark] = useDarkMode();
  const [isLoading, setIsLoading] = useState(false);
  const [submitError, setSubmitError] = useState<string>('');

  // Route state lives here (not inside VoyageForm) so both the dropdowns
  // and PortGlobe are controlled views onto the SAME state -- clicking a
  // marker on the globe and picking from a <select> both flow through
  // these same setters, keeping the two perfectly in sync.
  const [ports, setPorts] = useState<Port[]>([]);
  const [portsError, setPortsError] = useState('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [routeOptions, setRouteOptions] = useState<RouteOption[]>([]);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState('');
  const [selectedRouteIdx, setSelectedRouteIdx] = useState<number | 'either'>('either');

  // Load port catalog once.
  useEffect(() => {
    const controller = new AbortController();
    getPorts(controller.signal)
      .then(setPorts)
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setPortsError(err instanceof ApiError ? err.message : 'Could not load the port catalog.');
      });
    return () => controller.abort();
  }, []);

  // Fetch real route option(s) whenever both ends are chosen.
  useEffect(() => {
    if (!origin || !destination) {
      setRouteOptions([]);
      setRouteError('');
      return;
    }
    const controller = new AbortController();
    setRouteLoading(true);
    setRouteError('');
    getRoutes(origin, destination, controller.signal)
      .then((options) => {
        setRouteOptions(options);
        setSelectedRouteIdx(options.length > 1 ? 'either' : 0);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setRouteOptions([]);
        setRouteError(err instanceof ApiError ? err.message : 'Could not compute a route for this port pair.');
      })
      .finally(() => setRouteLoading(false));
    return () => controller.abort();
  }, [origin, destination]);

  // Globe marker click -> fills whichever dropdown PortGlobe decided (see
  // its onSelectPort role heuristic); picking the SAME port again for the
  // role it already holds clears it, so re-clicking a marker toggles it off.
  const handleSelectPort = useCallback(
    (portName: string, role: 'origin' | 'destination') => {
      if (role === 'origin') {
        setOrigin((prev) => (prev === portName ? '' : portName));
      } else {
        setDestination((prev) => (prev === portName ? '' : portName));
      }
    },
    []
  );

  // Route actually displayed right now (respects the "let optimizer choose"
  // / specific-option radio state), fed to the globe's real-path layer.
  const activeRoute: RouteOption | null =
    routeOptions.length === 0
      ? null
      : selectedRouteIdx === 'either'
        ? routeOptions[0]
        : routeOptions[selectedRouteIdx] ?? routeOptions[0];

  const runWith = useCallback(
    async (request: OptimizationRequest) => {
      setIsLoading(true);
      setSubmitError('');
      try {
        const response = await runOptimization(request);
        navigate('/results', { state: { request, candidates: response.pareto_front } });
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : 'An unexpected error occurred while contacting the optimization service.';
        setSubmitError(message);
      } finally {
        setIsLoading(false);
      }
    },
    [navigate]
  );

  return (
    <div>
      {/* Header band -- a contained (not full-bleed) navy strip rather than
          a photo hero: this is a working form that needs to be usable
          immediately, so the bold typographic treatment from Home/About
          carries the page's tone without pushing the form below the fold.
          brand-navy (not primary) per the established dark-mode rule. */}
      <div className="border-b border-border bg-brand-navy">
        <div className="mx-auto max-w-[1500px] px-4 py-12 sm:px-6 sm:py-16 lg:py-20">
          <p className="mb-4 inline-flex items-center rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-widest text-white">
            Voyage Setup
          </p>
          <h1 className="max-w-4xl text-5xl font-black leading-[1.05] tracking-tight text-white sm:text-6xl lg:text-[64px]">
            Set what you know. Leave the rest to the optimizer.
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-white/80">
            Pin an exact vessel, route, cargo load, speed or fuel type — or leave any of it open.
            Q-Fleet AI searches everything unspecified and returns a Pareto front of non-dominated
            trade-offs.
          </p>
        </div>
      </div>

      <div className="mx-auto flex max-w-[1500px] flex-col gap-8 px-4 py-10 sm:px-6 sm:py-12">
        {submitError && (
          <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            {submitError}
          </div>
        )}

        {/* LAYOUT NOTE: the page used to be a permanent 2-column grid (form
            left, sticky globe right) for its ENTIRE height. Per the
            "route will take the whole horizontal space ... vessel will
            come same full horizontal space" feedback, that split now only
            applies to the Route step specifically -- VoyageForm renders
            Route and this globe panel side-by-side internally (via the
            `routePanel` prop) and every step after Route (Vessel, Cargo,
            Speed, Fuel, Deadline, Weather, Advanced) is a plain full-width
            row below with no side column. The globe doesn't disappear once
            a route is picked -- it just stops being a page-wide permanent
            column and instead stays paired with Route, "going up with"
            the rest of the page as later full-width steps grow beneath it. */}
        <VoyageForm
          onRun={runWith}
          isLoading={isLoading}
          isDark={isDark}
          ports={ports}
          portsError={portsError}
          origin={origin}
          destination={destination}
          onOriginChange={setOrigin}
          onDestinationChange={setDestination}
          routeOptions={routeOptions}
          routeLoading={routeLoading}
          routeError={routeError}
          selectedRouteIdx={selectedRouteIdx}
          onSelectedRouteIdxChange={setSelectedRouteIdx}
          routePanel={
            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
              <div className="flex items-start gap-3 border-b border-border/70 p-5 sm:p-6">
                <span
                  className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent"
                  aria-hidden="true"
                >
                  <RouteIcon size={22} />
                </span>
                <div>
                  <h2 className="text-lg font-extrabold tracking-tight text-foreground sm:text-xl">Port Map</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Click a port to set origin/destination, or pick from the form — both stay in sync.
                  </p>
                </div>
              </div>
              <div className="p-3 sm:p-4">
                <PortGlobe
                  origin={origin}
                  destination={destination}
                  onSelectPort={handleSelectPort}
                  selectedRoute={activeRoute}
                  isDark={isDark}
                  className="overflow-hidden rounded-lg"
                />
              </div>
            </div>
          }
        />
      </div>
    </div>
  );
}
