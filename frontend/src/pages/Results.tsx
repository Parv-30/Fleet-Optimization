import { FileText, Pencil } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import OptionCards from '../components/results/OptionCards';
import OptionDetail from '../components/results/OptionDetail';
import OptionsTable from '../components/results/OptionsTable';
import TradeoffChart from '../components/results/TradeoffChart';
import { dateText, number } from '../components/results/format';
import Button from '../components/ui/Button';
import { buttonClass } from '../components/ui/buttonClass';
import PageHeader from '../components/ui/PageHeader';
import { EmptyState } from '../components/ui/states';
import Tabs from '../components/ui/Tabs';
import { decide, groupVoyages, whyConstant } from '../lib/reasoning';
import { getRun, listRuns, type Run } from '../lib/runs';
import { OBJECTIVE_META, type OptimizationCandidate } from '../types';

const PAGE = 'mx-auto flex max-w-[1400px] flex-col gap-4 px-4 py-6 sm:px-6';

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
    <div className={PAGE}>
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
      <div className={PAGE}>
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

  const { cargo_tonnes: cargo } = request.constraints ?? {};
  const summary = [
    voyage.label,
    cargo != null ? `${number(cargo)} t cargo` : null,
    `${candidates.length} option${candidates.length === 1 ? '' : 's'}`,
    `run ${dateText(createdAt)}`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className={PAGE}>
      <PageHeader
        title="Results"
        description={summary}
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => navigate(`/plan?run=${encodeURIComponent(run.id)}`)}
              icon={<Pencil size={16} aria-hidden="true" />}
            >
              Edit voyage plan
            </Button>
            <Button
              onClick={() => navigate(`/report?run=${encodeURIComponent(run.id)}`, { state: { request, candidates } })}
              icon={<FileText size={16} aria-hidden="true" />}
            >
              Generate report
            </Button>
          </>
        }
      />

      {voyages.length > 1 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-border bg-card px-4 py-3">
          <label className="flex items-center gap-2 text-sm font-bold text-foreground">
            Voyage
            <select
              value={voyage.key}
              onChange={(e) => setVoyageKey(e.target.value)}
              className="cursor-pointer rounded-lg border border-border bg-background px-2 py-1.5 text-sm font-medium text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {voyages.map((v) => (
                <option key={v.key} value={v.key}>
                  {v.label} ({v.indices.length})
                </option>
              ))}
            </select>
          </label>
          <p className="text-xs text-muted-foreground">
            This run covers {voyages.length} different voyages. Options are compared only within the one shown.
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
  const [tab, setTab] = useState<'chart' | 'table'>('chart');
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
      {/* With one option there is nothing to say about differences. */}
      {candidates.length > 1 && decision.constant.length > 0 && (
        <div className="rounded-xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
          <p className="font-bold text-foreground">Left out below because every option is the same</p>
          <ul className="mt-1 list-disc pl-4">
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
        className="scroll-mt-16 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <OptionDetail {...shared} />
      </div>

      {candidates.length > 1 && (
        <Tabs
          label="Compare all options"
          tabs={[
            { id: 'chart', label: 'Chart' },
            { id: 'table', label: `All options (${candidates.length})` },
          ]}
          value={tab}
          onChange={setTab}
        >
          {tab === 'chart' ? (
            <TradeoffChart {...shared} />
          ) : (
            <OptionsTable {...shared} />
          )}
        </Tabs>
      )}
    </>
  );
}
