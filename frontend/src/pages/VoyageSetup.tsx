import { lazy, useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import VoyageForm from '../components/VoyageForm';
import { BLANK_PLAN, fromRequest, type PlanPrefill } from '../components/plan/fromRequest';
import { useRouteOptions } from '../components/plan/useRouteOptions';
import PageHeader from '../components/ui/PageHeader';
import { ApiError, getPorts, runOptimization } from '../api';
import { useDarkMode } from '../useDarkMode';
import { getRun, saveRun } from '../lib/runs';
import type { OptimizationRequest, Port } from '../types';

// The globe library is most of this page's size; MapPanel shows a fallback.
const PortGlobe = lazy(() => import('../components/PortGlobe'));

// /plan?run=<id> starts from that saved run's request; /plan starts blank.
export default function VoyageSetup() {
  const [params] = useSearchParams();
  const runId = params.get('run');
  // Keyed, so moving between /plan and /plan?run= starts a fresh form.
  return <PlanScreen key={runId ?? ''} runId={runId} />;
}

// A finished run is saved (lib/runs.ts) and opened at /results?run=<id>.
function PlanScreen({ runId }: { runId: string | null }) {
  const [{ initial, missing }] = useState<{ initial: PlanPrefill; missing: boolean }>(() => {
    const run = runId ? getRun(runId) : undefined;
    return { initial: run ? fromRequest(run.request) : BLANK_PLAN, missing: Boolean(runId) && !run };
  });
  const navigate = useNavigate();
  const [isDark] = useDarkMode();
  const [isLoading, setIsLoading] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Ports and the chosen pair live here so the form and the globe share them.
  const [ports, setPorts] = useState<Port[]>([]);
  const [portsError, setPortsError] = useState('');
  const [portsAttempt, setPortsAttempt] = useState(0);
  const [origin, setOrigin] = useState(initial.origin);
  const [destination, setDestination] = useState(initial.destination);
  const route = useRouteOptions(origin, destination, initial);

  useEffect(() => {
    const controller = new AbortController();
    getPorts(controller.signal)
      .then((list) => {
        setPorts(list);
        setPortsError('');
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setPortsError(err instanceof ApiError ? err.message : 'Could not load the port catalog.');
      });
    return () => controller.abort();
  }, [portsAttempt]);

  // Picking the port a role already holds clears it.
  const handleSelectPort = useCallback((portName: string, role: 'origin' | 'destination') => {
    const toggle = (prev: string) => (prev === portName ? '' : portName);
    if (role === 'origin') setOrigin(toggle);
    else setDestination(toggle);
  }, []);

  const activeRoute = route.options[route.selected === 'either' ? 0 : route.selected] ?? null;

  const runWith = useCallback(
    async (request: OptimizationRequest) => {
      setIsLoading(true);
      setSubmitError('');
      try {
        const response = await runOptimization(request);
        const run = saveRun(request, response.pareto_front);
        navigate(`/results?run=${run.id}`);
      } catch (err) {
        setSubmitError(
          err instanceof ApiError
            ? err.message
            : 'An unexpected error occurred while contacting the optimization service.',
        );
      } finally {
        setIsLoading(false);
      }
    },
    [navigate],
  );

  return (
    <div className="flex flex-col gap-4 px-4 pt-4 lg:px-6 lg:pt-6">
      <PageHeader title="Plan a voyage" description="Set what you know. Anything left open is searched for you." />
      {missing && (
        <p role="status" className="text-sm text-muted-foreground">
          That saved run is no longer available, so this is a blank form.
        </p>
      )}
      <VoyageForm
        initial={initial}
        onRun={runWith}
        isLoading={isLoading}
        submitError={submitError}
        isDark={isDark}
        ports={ports}
        portsError={portsError}
        onRetryPorts={() => setPortsAttempt((n) => n + 1)}
        origin={origin}
        destination={destination}
        onOriginChange={setOrigin}
        onDestinationChange={setDestination}
        route={route}
        map={
          <PortGlobe
            ports={ports}
            origin={origin}
            destination={destination}
            onSelectPort={handleSelectPort}
            selectedRoute={activeRoute}
            isDark={isDark}
            className="overflow-hidden rounded-lg"
          />
        }
      />
    </div>
  );
}
