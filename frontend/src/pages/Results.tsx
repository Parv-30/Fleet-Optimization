import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import OptionCards from '../components/results/OptionCards';
import OptionDetail from '../components/results/OptionDetail';
import OptionsTable from '../components/results/OptionsTable';
import TradeoffChart from '../components/results/TradeoffChart';
import { dateText, number } from '../components/results/format';
import Emblem from '../components/ui/Emblem';
import Button from '../components/ui/Button';
import { buttonClass } from '../components/ui/buttonClass';
import PageHeader from '../components/ui/PageHeader';
import { pageClass } from '../components/ui/pageClass';
import { EmptyState } from '../components/ui/states';
import { decide, groupVoyages, whyConstant } from '../lib/reasoning';
import { getRun, listRuns, type Run } from '../lib/runs';
import { OBJECTIVE_META, type OptimizationCandidate } from '../types';

// Shows the run named by ?run=<id>, else the latest one. Keyed by run id so
// the view's state resets when the selected run changes.
export default function Results() {
  const [params] = useSearchParams();
  const id = params.get('run');
  const run = useMemo(() => (id ? getRun(id) : listRuns()[0]), [id]);
  if (id && !run) return <MissingRun />;
  return <ResultsView key={run?.id ?? 'none'} run={run} />;
}

function MissingRun() {
  return (
    <div className={pageClass}>
      <PageHeader title="Results" />
      <EmptyState
        title="This run is no longer saved"
        action={
          <div className="flex flex-wrap justify-center gap-2">
            {listRuns().length > 0 && (
              <Link to="/results" className={buttonClass()}>
                View the latest run
              </Link>
            )}
            <Link to="/plan" className={buttonClass('secondary')}>
              Plan a voyage
            </Link>
          </div>
        }
      >
        Only the most recent runs are kept in this browser, and this one is not among them.
      </EmptyState>
    </div>
  );
}

function ResultsView({ run }: { run: Run | undefined }) {
  if (!run || run.candidates.length === 0) {
    return (
      <div className={pageClass}>
        <PageHeader title="Results" />
        <EmptyState
          title={run ? 'This run returned no options' : 'No results yet'}
          action={
            <Link to={run ? `/plan?run=${run.id}` : '/plan'} className={buttonClass()}>
              Plan a voyage
            </Link>
          }
        >
          {run ? 'Try widening the constraints and run it again.' : 'Plan a voyage and run the optimizer to compare options here.'}
        </EmptyState>
      </div>
    );
  }
  return <RunScreen run={run} />;
}

function RunScreen({ run }: { run: Run }) {
  const { request, createdAt } = run;
  const navigate = useNavigate();
  const voyages = useMemo(() => groupVoyages(run.candidates, request), [run, request]);
  const [voyageKey, setVoyageKey] = useState(voyages[0].key);
  const voyage = voyages.find((v) => v.key === voyageKey) ?? voyages[0];
  const candidates = useMemo(() => voyage.indices.map((i) => run.candidates[i]), [run, voyage]);

  const { cargo_tonnes: cargo, route_via: requestedVia } = request.constraints ?? {};
  // Named only when every option goes the same way.
  const vias = new Set(candidates.map((c) => c.via || requestedVia));
  const via = vias.size === 1 ? [...vias][0] : undefined;
  const facts = [
    cargo != null ? `${number(cargo)} t` : null,
    via ? `via ${via}` : null,
    `${candidates.length} option${candidates.length === 1 ? '' : 's'}`,
    `run ${dateText(createdAt)}`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className={pageClass}>
      {/* A <div>, not <header>: the print stylesheet hides every <header>. */}
      <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-14">
        <div className="min-w-0">
          <h1 className="break-words text-[clamp(44px,6.4vw,80px)] leading-[1.05]">
            {voyage.label.replace(' → ', ' to ')}
          </h1>
          <p className="mt-5 text-[17px] text-muted-foreground">{facts}</p>
          <div className="mt-9 flex flex-wrap gap-3 print:hidden">
            <Button
              onClick={() => navigate(`/report?run=${encodeURIComponent(run.id)}`, { state: { request, candidates } })}
            >
              Export report
            </Button>
            <Button variant="secondary" onClick={() => navigate(`/plan?run=${encodeURIComponent(run.id)}`)}>
              Edit plan
            </Button>
          </div>
        </div>
        <Emblem className="max-w-[340px] print:hidden" />
      </div>

      {voyages.length > 1 && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border border-border bg-card px-5 py-5 sm:px-8">
          <label className="flex min-w-0 flex-wrap items-center gap-3 text-sm font-semibold text-foreground">
            Voyage
            <select
              value={voyage.key}
              onChange={(e) => setVoyageKey(e.target.value)}
              className="min-h-11 max-w-full cursor-pointer border bg-background px-3 py-2 text-sm font-medium text-foreground"
            >
              {voyages.map((v) => (
                <option key={v.key} value={v.key}>
                  {v.label} ({v.indices.length})
                </option>
              ))}
            </select>
          </label>
          <p className="text-[13px] text-muted-foreground">
            {voyages.length} voyages in this run. Options are compared within one voyage.
          </p>
        </div>
      )}

      <VoyageView key={voyage.key} run={run} candidates={candidates} />
    </div>
  );
}

function VoyageView({ run, candidates }: { run: Run; candidates: OptimizationCandidate[] }) {
  const { request, createdAt } = run;
  const decision = useMemo(() => decide(candidates, request, createdAt), [candidates, request, createdAt]);
  const [selected, setSelected] = useState(decision.recommended);
  const detail = useRef<HTMLDivElement>(null);
  const cargo = request.constraints?.cargo_tonnes;

  const select = (index: number) => {
    setSelected(index);
    // Also scrolls the panel into view.
    detail.current?.focus();
  };
  const shared = { candidates, decision, request, createdAt, selected, onSelect: select };

  return (
    <>
      <OptionCards {...shared} />
      <div className="mt-12 flex min-w-0 flex-col gap-6">
        {/* With one option there is nothing to say about differences. */}
        {candidates.length > 1 && decision.constant.length > 0 && (
          <div className="border border-border bg-card px-5 py-5 text-[13px] text-muted-foreground sm:px-8">
            <p className="font-semibold text-foreground">Left out below because every option is the same</p>
            <ul className="mt-2 list-disc pl-4">
              {decision.constant.map((key) => (
                <li key={key}>
                  {OBJECTIVE_META[key].label}: {whyConstant(key, candidates, cargo)}.
                </li>
              ))}
            </ul>
          </div>
        )}

        <div
          ref={detail}
          tabIndex={-1}
          role="region"
          aria-label="Option details"
          className="min-w-0 scroll-mt-6"
        >
          <OptionDetail {...shared} />
        </div>
      </div>

      {candidates.length > 1 && (
        <>
          <div className="mt-12 min-w-0">
            <TradeoffChart {...shared} />
          </div>
          <div className="mt-12 min-w-0">
            <OptionsTable {...shared} />
          </div>
        </>
      )}
    </>
  );
}
