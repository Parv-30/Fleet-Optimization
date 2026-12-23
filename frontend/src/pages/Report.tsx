import { ArrowLeft, Printer } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import Benchmark from '../components/report/Benchmark';
import Constraints from '../components/report/Constraints';
import VoyageReport from '../components/report/VoyageReport';
import { dateText } from '../components/results/format';
import Button from '../components/ui/Button';
import { buttonClass } from '../components/ui/buttonClass';
import PageHeader from '../components/ui/PageHeader';
import Panel from '../components/ui/Panel';
import { EmptyState } from '../components/ui/states';
import { groupVoyages } from '../lib/reasoning';
import { getRun } from '../lib/runs';
import type { OptimizationCandidate, OptimizationRequest } from '../types';

const PAGE = 'mx-auto flex max-w-[1100px] flex-col gap-4 px-4 py-6 sm:px-6 print:max-w-none print:p-0';

interface LocationState {
  request: OptimizationRequest | null;
  candidates: OptimizationCandidate[];
}

/**
 * Printable summary of a run. Results passes the voyage it is showing as router
 * state; /report?run=<id> alone covers every voyage of the saved run.
 */
export default function Report() {
  const [params] = useSearchParams();
  const state = useLocation().state as LocationState | null;
  const id = params.get('run');
  const run = useMemo(() => (id ? getRun(id) : undefined), [id]);
  const [generatedAt] = useState(() => new Date().toISOString());

  const request = useMemo(() => state?.request ?? run?.request ?? {}, [state, run]);
  // A run named in the address but since deleted has no report, even if Back
  // brings its options along.
  const deleted = Boolean(id) && !run;
  const candidates = useMemo(
    () => (deleted ? [] : (state?.candidates ?? run?.candidates ?? [])),
    [deleted, state, run],
  );
  const voyages = useMemo(
    () =>
      groupVoyages(candidates, request).map((v) => ({
        ...v,
        candidates: v.indices.map((i) => candidates[i]),
      })),
    [candidates, request],
  );
  const runVoyages = useMemo(() => (run ? groupVoyages(run.candidates, run.request).length : 0), [run]);
  // Arrival times count from when the run was made.
  const createdAt = run?.createdAt ?? generatedAt;

  if (candidates.length === 0) {
    return (
      <div className={PAGE}>
        <PageHeader title="Voyage report" />
        <EmptyState
          title={id && !run ? 'This run is no longer saved' : run ? 'This run returned no options' : 'No report to show'}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/history" className={buttonClass('secondary')}>
                Open history
              </Link>
              <Link to={run ? `/plan?run=${run.id}` : '/plan'} className={buttonClass()}>
                Plan a voyage
              </Link>
            </div>
          }
        >
          A report is made from a saved run.
        </EmptyState>
      </div>
    );
  }

  return (
    <div className={PAGE}>
      <PageHeader
        title="Voyage report"
        description={[
          'Q-Fleet AI',
          voyages.length === 1 ? voyages[0].label : `${voyages.length} voyages`,
          run && `run ${dateText(run.createdAt)}`,
          `generated ${dateText(generatedAt)}`,
        ]
          .filter(Boolean)
          .join(' · ')}
        actions={
          <div className="print-hide flex flex-wrap gap-2">
            <Link to={run ? `/results?run=${run.id}` : '/results'} className={buttonClass('secondary')}>
              <ArrowLeft size={16} aria-hidden="true" />
              Results
            </Link>
            <Button onClick={() => window.print()} icon={<Printer size={16} aria-hidden="true" />}>
              Print / Save as PDF
            </Button>
          </div>
        }
      />

      {run && runVoyages > voyages.length && (
        <p className="text-sm text-muted-foreground">
          This run also covers {runVoyages - voyages.length} other voyage
          {runVoyages - voyages.length === 1 ? '' : 's'} not included here.{' '}
          <Link
            to={`/report?run=${encodeURIComponent(run.id)}`}
            className="print-hide font-semibold text-accent underline"
          >
            Report on all {runVoyages}
          </Link>
        </p>
      )}

      {voyages.map((v) => (
        <VoyageReport
          key={v.key}
          label={voyages.length > 1 ? v.label : undefined}
          candidates={v.candidates}
          request={request}
          createdAt={createdAt}
        />
      ))}

      <Constraints request={request} />

      <Panel title="How the options were found" className="report-section">
        <div className="space-y-2 text-sm text-foreground">
          <p>
            A quantum-inspired particle swarm (QPSO) tries combinations of vessel, route, speed and fuel. Models
            estimate fuel use, cost, voyage time and lifecycle emissions for each one.
          </p>
          <p>
            A second step (NSGA-II) drops any option that another one equals or beats on every goal and beats on at
            least one. The recommendation is chosen from those left. All figures are estimates, not guarantees.
          </p>
        </div>
      </Panel>

      <Benchmark />
    </div>
  );
}
