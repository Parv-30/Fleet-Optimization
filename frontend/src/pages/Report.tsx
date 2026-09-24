import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, BarChart3, Compass, Loader2, Printer, RotateCcw } from 'lucide-react';
import EmptyState from '../components/EmptyState';
import { ApiError } from '../api';
import { prefetchBenchmark, resetBenchmarkPrefetch } from '../lib/benchmarkPrefetch';
import {
  BENCHMARK_ALGORITHM_LABELS,
  OBJECTIVE_KEYS,
  OBJECTIVE_META,
  type AlgorithmProblemSizeResult,
  type BenchmarkAlgorithm,
  type FuelType,
  type OptimizationCandidate,
  type OptimizationRequest,
} from '../types';

interface LocationState {
  request: OptimizationRequest | null;
  candidates: OptimizationCandidate[];
}

type BenchmarkStatus = 'idle' | 'loading' | 'success' | 'error';

// Problem-size display order -- matches optimization-service/app/
// benchmark.py's DEFAULT_PROBLEM_SIZES ("small", "medium", "large").
const PROBLEM_SIZE_ORDER = ['small', 'medium', 'large'];
const ALGORITHM_ORDER: BenchmarkAlgorithm[] = ['qpso_nsga2', 'pso_nsga2', 'pso_scalarization'];

function fmt(n: number, digits = 2): string {
  return n.toLocaleString(undefined, { maximumFractionDigits: digits });
}

function formatConstraintValue(value: unknown): string {
  if (value === null || value === undefined) return 'Not constrained';
  if (Array.isArray(value)) return value.length ? value.join(', ') : 'Not constrained';
  return String(value);
}

/**
 * Printable decision-support report for one optimization run: voyage
 * constraints, an algorithm-details section (adapted from qpso.py's/
 * nsga2.py's own module docstrings), the full Pareto-front candidate table,
 * a client-derived fuel/emissions breakdown, and a benchmarking section
 * revealed on demand from POST /api/benchmark.
 *
 * REVEAL-ON-CLICK + PREFETCH DESIGN: the benchmark comparison is real CPU
 * work in optimization-service -- even its fast/default path measures
 * ~80s (see that service's app/main.py's `_FAST_DEFAULT_MAX_SEEDS`
 * comment) -- so this page does NOT fetch it automatically on mount the
 * way an earlier revision did. Instead:
 *   1. Results.tsx already started the request in the background as soon
 *      as a Pareto front was on screen (see lib/benchmarkPrefetch.ts) --
 *      by the time a user reaches this page, that request has often had
 *      the whole time-on-Results to finish.
 *   2. This section stays collapsed (`benchmarkStatus === 'idle'`) behind
 *      a "Show benchmark" button until the user actually asks for it --
 *      most report views/prints don't need this section, so eagerly
 *      showing a spinner for content nobody asked to see yet was wasted
 *      attention. Clicking the button awaits the SAME cached promise
 *      Results.tsx started (prefetchBenchmark() returns the in-flight/
 *      already-resolved promise, not a new request), so revealing it is
 *      instant whenever the prefetch already finished, and only shows a
 *      spinner for whatever time remains if it hasn't.
 * The rest of the report (header/constraints/Pareto table/emissions
 * breakdown) needs no fetch at all -- it's built entirely from router
 * state -- so it is always fully interactive and printable regardless of
 * the benchmark section's state.
 */
export default function Report() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as LocationState | null;
  const candidates = state?.candidates ?? [];
  const request = state?.request ?? null;

  const [benchmarkStatus, setBenchmarkStatus] = useState<BenchmarkStatus>('idle');
  const [benchmarkResults, setBenchmarkResults] = useState<AlgorithmProblemSizeResult[]>([]);
  const [benchmarkError, setBenchmarkError] = useState('');
  const [generatedAt] = useState(() => new Date());

  const showBenchmark = () => {
    setBenchmarkStatus('loading');
    setBenchmarkError('');
    // Reuses Results.tsx's already-in-flight (or already-resolved) request
    // rather than starting a second one -- see lib/benchmarkPrefetch.ts.
    prefetchBenchmark()
      .then((res) => {
        setBenchmarkResults(res.results);
        setBenchmarkStatus('success');
      })
      .catch((err) => {
        setBenchmarkError(
          err instanceof ApiError ? err.message : 'An unexpected error occurred while running the benchmark.'
        );
        setBenchmarkStatus('error');
      });
  };

  const retryBenchmark = () => {
    // A plain re-await of the cached promise would just re-reject with the
    // same already-failed result -- discard the cache first so this fires
    // a genuinely new request.
    resetBenchmarkPrefetch();
    showBenchmark();
  };

  const fuelBreakdown = useMemo(() => {
    const byFuel = new Map<FuelType, OptimizationCandidate[]>();
    for (const c of candidates) {
      const list = byFuel.get(c.fuel) ?? [];
      list.push(c);
      byFuel.set(c.fuel, list);
    }
    return Array.from(byFuel.entries()).map(([fuel, group]) => {
      const values = group.map((c) => c.objectives.lifecycle_ghg);
      return {
        fuel,
        count: group.length,
        minGhg: Math.min(...values),
        maxGhg: Math.max(...values),
      };
    });
  }, [candidates]);

  const groupedBenchmark = useMemo(() => {
    const groups = new Map<string, AlgorithmProblemSizeResult[]>();
    for (const r of benchmarkResults) {
      const list = groups.get(r.problem_size) ?? [];
      list.push(r);
      groups.set(r.problem_size, list);
    }
    return PROBLEM_SIZE_ORDER.filter((name) => groups.has(name)).map((name) => ({
      problem_size: name,
      rows: (groups.get(name) ?? []).slice().sort(
        (a, b) => ALGORITHM_ORDER.indexOf(a.algorithm) - ALGORITHM_ORDER.indexOf(b.algorithm)
      ),
    }));
  }, [benchmarkResults]);

  if (!state || candidates.length === 0) {
    return (
      <div className="mx-auto flex max-w-[1400px] flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
        <EmptyState />
        <Link
          to="/voyage-setup"
          className="flex w-fit cursor-pointer items-center gap-2 rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground shadow-sm transition-all duration-200 hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Go to Voyage Setup
        </Link>
      </div>
    );
  }

  const constraints = request?.constraints ?? null;
  const constraintRows: { label: string; value: unknown }[] = constraints
    ? [
        { label: 'Origin', value: constraints.origin },
        { label: 'Destination', value: constraints.destination },
        { label: 'Vessel', value: constraints.vessel_id },
        { label: 'Vessel type', value: constraints.vessel_type },
        { label: 'Cargo (tonnes)', value: constraints.cargo_tonnes },
        { label: 'Speed (knots)', value: constraints.speed_knots },
        { label: 'Speed range (knots)', value:
            constraints.speed_min_knots != null || constraints.speed_max_knots != null
              ? `${constraints.speed_min_knots ?? '—'} – ${constraints.speed_max_knots ?? '—'}`
              : null,
        },
        { label: 'Allowed fuels', value: constraints.allowed_fuels },
        { label: 'Delivery deadline', value: constraints.delivery_deadline },
      ]
    : [];

  return (
    <div className="mx-auto flex max-w-[1100px] flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10 print:max-w-none print:gap-4 print:px-0 print:py-0">
      {/* Screen-only controls: hidden entirely when printing via .print-hide. */}
      <div className="print-hide flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Voyage Report</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Printable decision-support summary for this optimization run.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex w-fit cursor-pointer items-center gap-2 rounded-lg border-2 border-primary px-4 py-2 text-sm font-semibold text-primary transition-all duration-200 hover:bg-primary hover:text-primary-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Back to Results
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex w-fit cursor-pointer items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-all duration-200 hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background"
          >
            <Printer size={16} aria-hidden="true" />
            Print / Save as PDF
          </button>
        </div>
      </div>

      {/* --- Report header ------------------------------------------------- */}
      <section className="report-section rounded-xl border border-border bg-card p-5 shadow-sm print:border-black print:shadow-none">
        <div className="mb-1 flex items-center gap-2 text-primary print:text-black">
          <Compass size={20} aria-hidden="true" />
          <h2 className="text-lg font-bold text-foreground print:text-black">Q-Fleet AI — Voyage Optimization Report</h2>
        </div>
        <p className="text-xs text-muted-foreground print:text-black">
          Generated {generatedAt.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' })}
        </p>

        <h3 className="mb-2 mt-4 text-sm font-semibold uppercase tracking-wide text-muted-foreground print:text-black">
          Voyage constraints used for this run
        </h3>
        {constraints ? (
          <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
            {constraintRows.map((row) => (
              <div key={row.label} className="flex flex-col">
                <span className="text-xs text-muted-foreground print:text-black">{row.label}</span>
                <span className="font-data text-foreground print:text-black">{formatConstraintValue(row.value)}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground print:text-black">
            No explicit constraints were set — this run searched the full default QPSO search space
            (all vessels, routes, the default speed range, and all propulsion fuel types).
          </p>
        )}
        {request && (
          <p className="mt-3 text-xs text-muted-foreground print:text-black">
            QPSO run configuration: {request.iterations ?? 30} iterations, swarm size{' '}
            {request.swarm_size ?? 20}
            {request.seed != null ? `, seed ${request.seed}` : ''}.
          </p>
        )}
      </section>

      {/* --- Algorithm details ---------------------------------------------- */}
      <section className="report-section rounded-xl border border-border bg-card p-5 shadow-sm print:border-black print:shadow-none">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground print:text-black">
          Algorithm details
        </h2>
        <div className="flex flex-col gap-3 text-sm text-foreground print:text-black">
          <p>
            Q-Fleet AI searches a 4-dimensional mixed discrete/continuous space (vessel, route,
            speed, propulsion fuel) using <strong>QPSO</strong> (Quantum-behaved Particle Swarm
            Optimization). Unlike classical velocity-based PSO, QPSO particles have no velocity
            vector — each particle&apos;s next position is drawn from a delta-potential-well
            distribution centered between its personal best and the swarm&apos;s global best,
            letting a particle reach any point in the search space with nonzero probability each
            iteration. This broader exploration is why QPSO was chosen over vanilla PSO or a GA for
            a space where three of the four dimensions are discrete choices approximated by a
            continuous position value.
          </p>
          <p>
            QPSO is fundamentally single-objective: each particle&apos;s personal best and the
            swarm&apos;s global best are chosen via a fixed-weight <em>scalarized</em> fitness, used
            only to steer the swarm&apos;s search direction. Every particle&apos;s evaluated
            candidate, from every iteration, is accumulated into one population and handed to{' '}
            <strong>NSGA-II</strong> (Non-dominated Sorting Genetic Algorithm II — Deb, Pratap,
            Agarwal &amp; Meyarivan, 2002), which performs the real multi-objective selection using
            Pareto dominance across all six objectives (fuel consumption, operating cost, lifecycle
            GHG emissions, reliability, cargo satisfaction, fleet utilization). NSGA-II&apos;s
            ranking is authoritative — QPSO&apos;s scalarized fitness never determines the final
            Pareto front returned below.
          </p>
          <p className="text-xs text-muted-foreground print:text-black">
            Each QPSO candidate is scored by round-tripping through prediction-service (XGBoost
            fuel/cost/time model) and emissions-service (lifecycle GHG calculator) before NSGA-II
            ranks the full evaluated population into the Pareto front shown below.
          </p>
        </div>
      </section>

      {/* --- Pareto-front results table --------------------------------------- */}
      <section className="report-section rounded-xl border border-border bg-card p-5 shadow-sm print:border-black print:shadow-none">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground print:text-black">
          Pareto-front results ({candidates.length} candidate{candidates.length === 1 ? '' : 's'})
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border print:border-black">
                <th scope="col" className="px-2 py-1.5 text-left font-semibold text-muted-foreground print:text-black">Vessel</th>
                <th scope="col" className="px-2 py-1.5 text-left font-semibold text-muted-foreground print:text-black">Route</th>
                <th scope="col" className="px-2 py-1.5 text-right font-semibold text-muted-foreground print:text-black">Speed (kn)</th>
                <th scope="col" className="px-2 py-1.5 text-left font-semibold text-muted-foreground print:text-black">Fuel</th>
                {OBJECTIVE_KEYS.map((key) => (
                  <th key={key} scope="col" className="px-2 py-1.5 text-right font-semibold text-muted-foreground print:text-black">
                    {OBJECTIVE_META[key].label}
                    <div className="font-normal normal-case">({OBJECTIVE_META[key].unit})</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {candidates.map((c, idx) => (
                <tr
                  key={`${c.vessel}-${c.route}-${c.speed}-${c.fuel}-${idx}`}
                  className="report-row border-b border-border print:border-black"
                >
                  <td className="px-2 py-1.5 text-foreground print:text-black">{c.vessel}</td>
                  <td className="px-2 py-1.5 text-muted-foreground print:text-black">{c.route}</td>
                  <td className="px-2 py-1.5 text-right font-data text-foreground print:text-black">{c.speed}</td>
                  <td className="px-2 py-1.5 uppercase text-foreground print:text-black">{c.fuel}</td>
                  {OBJECTIVE_KEYS.map((key) => (
                    <td key={key} className="px-2 py-1.5 text-right font-data text-foreground print:text-black">
                      {fmt(c.objectives[key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* --- Emission / fuel breakdown ------------------------------------ */}
      <section className="report-section rounded-xl border border-border bg-card p-5 shadow-sm print:border-black print:shadow-none">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground print:text-black">
          Emission / fuel breakdown
        </h2>
        <p className="mb-3 text-xs text-muted-foreground print:text-black">
          Derived from the {candidates.length} candidate{candidates.length === 1 ? '' : 's'} in this
          Pareto front — lifecycle GHG range (tonnes CO2e) per propulsion fuel type appearing above.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border print:border-black">
                <th scope="col" className="px-2 py-1.5 text-left font-semibold text-muted-foreground print:text-black">Fuel</th>
                <th scope="col" className="px-2 py-1.5 text-right font-semibold text-muted-foreground print:text-black">Candidates</th>
                <th scope="col" className="px-2 py-1.5 text-right font-semibold text-muted-foreground print:text-black">
                  Lifecycle GHG range (t CO2e)
                </th>
              </tr>
            </thead>
            <tbody>
              {fuelBreakdown.map((row) => (
                <tr key={row.fuel} className="report-row border-b border-border print:border-black">
                  <td className="px-2 py-1.5 uppercase text-foreground print:text-black">{row.fuel}</td>
                  <td className="px-2 py-1.5 text-right font-data text-foreground print:text-black">{row.count}</td>
                  <td className="px-2 py-1.5 text-right font-data text-foreground print:text-black">
                    {fmt(row.minGhg)} – {fmt(row.maxGhg)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* --- Benchmarking / experimental results --------------------------- */}
      <section className="report-section rounded-xl border border-border bg-card p-5 shadow-sm print:border-black print:shadow-none">
        <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-muted-foreground print:text-black">
          Benchmarking / experimental results
        </h2>
        <p className="mb-3 text-xs text-muted-foreground print:text-black">
          QPSO + NSGA-II compared against two classical baselines (velocity-based PSO + NSGA-II, and
          traditional single-objective PSO + scalarization) across three problem sizes, aggregated
          as mean ± std across multiple random seeds. See optimization-service&apos;s benchmarking
          module for full methodology; numbers below are exactly what the live benchmark run
          returned — not adjusted or cherry-picked in either algorithm&apos;s favor.
        </p>

        {benchmarkStatus === 'idle' && (
          <div className="print-hide flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border p-8 text-center">
            <p className="text-sm text-muted-foreground">
              Compare QPSO+NSGA-II against classical PSO baselines across small/medium/large
              problem sizes.
            </p>
            <button
              type="button"
              onClick={showBenchmark}
              className="flex cursor-pointer items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-all duration-200 hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background"
            >
              <BarChart3 size={16} aria-hidden="true" />
              Show benchmark
            </button>
          </div>
        )}
        {/* Printing while the section is still idle/collapsed should not
            silently omit it -- the print stylesheet keeps this note visible
            on the page (only the screen-only button above is print-hidden)
            so a printed report explains why no benchmark numbers appear,
            rather than leaving the reader to wonder. */}
        {benchmarkStatus === 'idle' && (
          <p className="hidden text-xs text-muted-foreground print:block">
            Benchmark results were not generated for this printed report (not revealed before
            printing).
          </p>
        )}

        {benchmarkStatus === 'loading' && (
          <div
            role="status"
            aria-live="polite"
            className="print-hide flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border p-8 text-center"
          >
            <Loader2 size={24} className="animate-spin text-primary" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">Running the benchmark…</p>
            <p className="text-xs text-muted-foreground">
              Comparing QPSO+NSGA-II against classical PSO baselines across small/medium/large
              problem sizes. This can take a few seconds — the rest of the report above is already
              ready to print.
            </p>
          </div>
        )}

        {benchmarkStatus === 'error' && (
          <div role="alert" className="print-hide flex flex-col items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-6 text-center">
            <p className="text-sm font-semibold text-foreground">Benchmark request failed</p>
            <p className="max-w-md text-xs text-muted-foreground">{benchmarkError}</p>
            <button
              type="button"
              onClick={retryBenchmark}
              className="mt-1 flex cursor-pointer items-center gap-2 rounded-lg border-2 border-primary px-4 py-1.5 text-xs font-semibold text-primary transition-all duration-200 hover:bg-primary hover:text-primary-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <RotateCcw size={14} aria-hidden="true" />
              Retry
            </button>
          </div>
        )}

        {benchmarkStatus === 'success' && groupedBenchmark.length === 0 && (
          <p className="text-sm text-muted-foreground print:text-black">No benchmark results were returned.</p>
        )}

        {benchmarkStatus === 'success' &&
          groupedBenchmark.map(({ problem_size, rows }) => (
            <div key={problem_size} className="report-row mb-5 last:mb-0">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-foreground print:text-black">
                {problem_size} problem size
                {rows[0] ? ` (swarm ${rows[0].swarm_size} × ${rows[0].iterations} iterations, ${rows[0].seeds_run} seeds)` : ''}
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-border print:border-black">
                      <th scope="col" className="px-2 py-1.5 text-left font-semibold text-muted-foreground print:text-black">Algorithm</th>
                      <th scope="col" className="px-2 py-1.5 text-right font-semibold text-muted-foreground print:text-black">
                        Final fitness (mean ± std)
                      </th>
                      <th scope="col" className="px-2 py-1.5 text-right font-semibold text-muted-foreground print:text-black">
                        Wall-clock (s, mean ± std)
                      </th>
                      <th scope="col" className="px-2 py-1.5 text-right font-semibold text-muted-foreground print:text-black">
                        Pareto front size
                      </th>
                      <th scope="col" className="px-2 py-1.5 text-right font-semibold text-muted-foreground print:text-black">
                        Hypervolume
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.algorithm} className="border-b border-border print:border-black">
                        <td className="px-2 py-1.5 text-foreground print:text-black">
                          {BENCHMARK_ALGORITHM_LABELS[r.algorithm]}
                        </td>
                        <td className="px-2 py-1.5 text-right font-data text-foreground print:text-black">
                          {fmt(r.final_scalarized_fitness.mean, 3)} ± {fmt(r.final_scalarized_fitness.std, 3)}
                        </td>
                        <td className="px-2 py-1.5 text-right font-data text-foreground print:text-black">
                          {fmt(r.wall_clock_seconds.mean, 3)} ± {fmt(r.wall_clock_seconds.std, 3)}
                        </td>
                        <td className="px-2 py-1.5 text-right font-data text-foreground print:text-black">
                          {r.pareto_front_size ? `${fmt(r.pareto_front_size.mean, 1)} ± ${fmt(r.pareto_front_size.std, 1)}` : '—'}
                        </td>
                        <td className="px-2 py-1.5 text-right font-data text-foreground print:text-black">
                          {r.hypervolume ? `${fmt(r.hypervolume.mean, 1)} ± ${fmt(r.hypervolume.std, 1)}` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}

        <p className="mt-4 text-xs text-muted-foreground print:text-black">
          Lower final fitness and lower wall-clock time are better; higher Pareto front size and
          higher hypervolume indicate a broader, better-covering set of trade-off solutions. Only
          QPSO+NSGA-II and PSO+NSGA-II produce a Pareto front (front size / hypervolume), since
          PSO+scalarization returns a single best solution by design. QPSO&apos;s quantum-inspired
          exploration is expected to show its clearest advantage at larger problem sizes and over
          more iterations, not necessarily on every metric at every scale — read the numbers above
          as reported, not as a claim that one algorithm always wins.
        </p>
      </section>
    </div>
  );
}
