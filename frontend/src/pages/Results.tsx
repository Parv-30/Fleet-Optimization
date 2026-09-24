import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, FileText, LayoutGrid, Table2 } from 'lucide-react';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import LoadingState from '../components/LoadingState';
import ParetoChart from '../components/ParetoChart';
import ResultsSummary from '../components/ResultsSummary';
import ResultsTable from '../components/ResultsTable';
import ResultsCardList from '../components/ResultsCardList';
import { ApiError, runOptimization } from '../api';
import { prefetchBenchmark } from '../lib/benchmarkPrefetch';
import { useDarkMode } from '../useDarkMode';
import type { OptimizationCandidate, OptimizationRequest } from '../types';

interface LocationState {
  request: OptimizationRequest;
  candidates: OptimizationCandidate[];
}

export default function Results() {
  const location = useLocation();
  const navigate = useNavigate();
  const [isDark] = useDarkMode();
  const state = location.state as LocationState | null;

  const [candidates, setCandidates] = useState<OptimizationCandidate[]>(state?.candidates ?? []);
  const [lastRequest] = useState<OptimizationRequest | null>(state?.request ?? null);
  const [status, setStatus] = useState<'success' | 'loading' | 'error'>('success');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [highlightedIndex, setHighlightedIndex] = useState<number | null>(null);
  // Card view (ported from Fleet-Optimizer-main's ResultsCardList -- richer
  // hover-to-expand cards with color-coded fuel badges and sort controls)
  // is the default; the original sortable ResultsTable stays available as
  // an alternate, denser view via this toggle rather than being replaced.
  const [view, setView] = useState<'cards' | 'table'>('cards');

  const handleRetry = useCallback(async () => {
    if (!lastRequest) return;
    setStatus('loading');
    setErrorMessage('');
    try {
      const response = await runOptimization(lastRequest);
      setCandidates(response.pareto_front);
      setStatus('success');
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'An unexpected error occurred while contacting the optimization service.';
      setErrorMessage(message);
      setStatus('error');
    }
  }, [lastRequest]);

  const handleHighlight = useCallback((index: number) => {
    setHighlightedIndex(index === -1 ? null : index);
  }, []);

  // Start the QPSO+NSGA-II vs. classical-PSO benchmark as soon as a Pareto
  // front is on screen, well before the user has asked to see it. It only
  // ever surfaces on the Report page's Benchmarking section (via a "Show
  // benchmark" reveal there), but POST /api/benchmark's fast/default path
  // still measures ~80s of real CPU work in optimization-service (see that
  // service's app/main.py's `_FAST_DEFAULT_MAX_SEEDS` comment) -- firing it
  // here instead of waiting for Report to mount, or for a button click,
  // hides as much of that latency as possible behind however long the user
  // spends on Results before navigating onward. prefetchBenchmark() caches
  // the in-flight promise at module scope (see lib/benchmarkPrefetch.ts) so
  // this is a no-op if a result is already cached or in flight, and Report
  // reuses the exact same promise rather than starting a second request.
  useEffect(() => {
    if (candidates.length === 0) return;
    prefetchBenchmark().catch(() => {
      // Swallow here -- Report.tsx's own benchmark section (or a future
      // visit to it) is what surfaces/retries this error to the user; a
      // background prefetch failing silently before they've even asked to
      // see benchmark results should not interrupt the Results page.
    });
  }, [candidates.length]);

  // Nothing was passed via router state -- most likely a direct visit to
  // /results with no run behind it. Send the user back to set one up rather
  // than rendering an empty results page.
  if (!state) {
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

  return (
    <div className="mx-auto flex max-w-[1600px] flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Results</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Pareto-front comparison for the voyage constraints you set.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {status === 'success' && candidates.length > 0 && (
            <button
              type="button"
              onClick={() => navigate('/report', { state: { request: lastRequest, candidates } })}
              className="flex w-fit cursor-pointer items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-all duration-200 hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background"
            >
              <FileText size={16} aria-hidden="true" />
              Generate Report
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('/voyage-setup')}
            className="flex w-fit cursor-pointer items-center gap-2 rounded-lg border-2 border-primary px-4 py-2 text-sm font-semibold text-primary transition-all duration-200 hover:bg-primary hover:text-primary-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Edit voyage setup
          </button>
        </div>
      </div>

      {status === 'loading' && <LoadingState />}
      {status === 'error' && <ErrorState message={errorMessage} onRetry={handleRetry} />}
      {status === 'success' && candidates.length === 0 && <EmptyState />}
      {status === 'success' && candidates.length > 0 && (
        <div className="flex flex-col gap-4">
          <ResultsSummary
            candidates={candidates}
            onHighlight={handleHighlight}
            highlightedIndex={highlightedIndex}
          />
          <ParetoChart candidates={candidates} highlightedIndex={highlightedIndex} isDark={isDark} />

          <div className="flex items-center justify-end gap-1 rounded-lg border border-border bg-background p-1 self-end">
            <button
              type="button"
              onClick={() => setView('cards')}
              aria-pressed={view === 'cards'}
              className={`flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-ring ${
                view === 'cards'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <LayoutGrid size={13} aria-hidden="true" />
              Cards
            </button>
            <button
              type="button"
              onClick={() => setView('table')}
              aria-pressed={view === 'table'}
              className={`flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-ring ${
                view === 'table'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Table2 size={13} aria-hidden="true" />
              Table
            </button>
          </div>

          {view === 'cards' ? (
            <ResultsCardList
              candidates={candidates}
              highlightedIndex={highlightedIndex}
              onHighlight={handleHighlight}
              isDark={isDark}
            />
          ) : (
            <ResultsTable candidates={candidates} highlightedIndex={highlightedIndex} />
          )}
        </div>
      )}
    </div>
  );
}
