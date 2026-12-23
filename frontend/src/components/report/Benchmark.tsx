import { BarChart3, Loader2, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { ApiError } from '../../api';
import { prefetchBenchmark, resetBenchmarkPrefetch } from '../../lib/benchmarkPrefetch';
import {
  BENCHMARK_ALGORITHM_LABELS,
  type AggregatedMetric,
  type AlgorithmProblemSizeResult,
  type BenchmarkAlgorithm,
} from '../../types';
import { number } from '../results/format';
import Button from '../ui/Button';
import Panel from '../ui/Panel';
import { CELL, HEAD, TABLE } from './table';

const SIZES = ['small', 'medium', 'large'];
const ORDER: BenchmarkAlgorithm[] = ['qpso_nsga2', 'pso_nsga2', 'pso_scalarization'];

type State =
  | { status: 'idle' | 'loading' }
  | { status: 'error'; message: string }
  | { status: 'done'; results: AlgorithmProblemSizeResult[] };

/** One seed has no spread, so only its value is shown. */
function spread(metric: AggregatedMetric | null, digits: number, seeds: number): string {
  if (!metric) return '—';
  const mean = number(metric.mean, digits);
  return seeds > 1 ? `${mean} ± ${number(metric.std, digits)}` : mean;
}

/** Algorithm comparison, run only when asked for: it takes real server time. */
export default function Benchmark() {
  const [state, setState] = useState<State>({ status: 'idle' });

  const load = () => {
    setState({ status: 'loading' });
    prefetchBenchmark().then(
      ({ results }) => setState({ status: 'done', results }),
      (err) => {
        // Forget the failed request so that Retry sends a new one.
        resetBenchmarkPrefetch();
        setState({
          status: 'error',
          message: err instanceof ApiError ? err.message : 'An unexpected error occurred while running the benchmark.',
        });
      },
    );
  };

  return (
    <Panel
      title="Algorithm benchmark"
      // Nothing to print until there are numbers.
      className={`report-section report-long ${state.status === 'done' ? '' : 'print-hide'}`}
    >
      <p className="mb-3 text-xs text-muted-foreground">
        Compares the search algorithms with each other on synthetic data, using few random seeds. It is not about this
        voyage, and with so few runs small differences mean little.
      </p>

      {state.status === 'idle' && (
        <Button variant="secondary" onClick={load} icon={<BarChart3 size={16} aria-hidden="true" />}>
          Show benchmark
        </Button>
      )}
      {state.status === 'loading' && (
        <p role="status" className="flex items-center gap-2 text-sm text-foreground">
          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          Running the benchmark. This can take a while.
        </p>
      )}
      {state.status === 'error' && (
        <div role="alert" className="flex flex-col items-start gap-2 text-sm text-foreground">
          <p>{state.message}</p>
          <Button variant="secondary" size="sm" onClick={load} icon={<RotateCcw size={14} aria-hidden="true" />}>
            Retry
          </Button>
        </div>
      )}
      {state.status === 'done' && state.results.length === 0 && (
        <p className="text-sm text-muted-foreground">No benchmark results were returned.</p>
      )}
      {state.status === 'done' &&
        SIZES.map((size) => {
          const rows = state.results
            .filter((r) => r.problem_size === size)
            .sort((a, b) => ORDER.indexOf(a.algorithm) - ORDER.indexOf(b.algorithm));
          if (rows.length === 0) return null;
          const { swarm_size, iterations, seeds_run } = rows[0];
          return (
            <div key={size} className="report-row mb-4">
              <h3 className="mb-1 text-sm font-bold text-foreground">
                {size.charAt(0).toUpperCase() + size.slice(1)} problem: swarm {swarm_size}, {iterations} iterations,{' '}
                {seeds_run} seed{seeds_run === 1 ? '' : 's'}
              </h3>
              <div className="overflow-x-auto">
                <table className={TABLE}>
                  <thead>
                    <tr>
                      {['Algorithm', 'Fitness (lower is better)', 'Seconds', 'Front size', 'Hypervolume'].map((h) => (
                        <th key={h} scope="col" className={HEAD}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.algorithm}>
                        <th scope="row" className={`${CELL} min-w-40 text-left font-normal`}>
                          {BENCHMARK_ALGORITHM_LABELS[r.algorithm]}
                        </th>
                        <td className={`${CELL} font-data`}>{spread(r.final_scalarized_fitness, 3, r.seeds_run)}</td>
                        <td className={`${CELL} font-data`}>{spread(r.wall_clock_seconds, 3, r.seeds_run)}</td>
                        <td className={`${CELL} font-data`}>{spread(r.pareto_front_size, 1, r.seeds_run)}</td>
                        <td className={`${CELL} font-data`}>{spread(r.hypervolume, 1, r.seeds_run)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      {state.status === 'done' && (
        <p className="text-xs text-muted-foreground">
          {state.results.every((r) => r.seeds_run === 1)
            ? 'Each value comes from one seed, so there is no spread to show.'
            : 'Values are mean ± standard deviation; a single seed has no spread.'}{' '}
          Hypervolume (larger covers more trade-offs) is comparable only within one
          problem size. The single-result baseline has no front.
        </p>
      )}
    </Panel>
  );
}
