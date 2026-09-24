import { runBenchmark } from '../api';
import type { BenchmarkResponse } from '../types';

/**
 * Module-level cache for the benchmark request that Results.tsx kicks off
 * as soon as a run's Pareto front is in hand, so it is likely already
 * resolved by the time a user navigates to Report and reveals the
 * "Benchmarking / experimental results" section (see Report.tsx). This
 * exists because POST /api/benchmark's fast/default path still measures
 * ~80s of real CPU work in optimization-service (see that service's
 * app/main.py's `_FAST_DEFAULT_MAX_SEEDS` comment for the full timing
 * breakdown) -- starting the fetch on Results mount rather than on Report
 * mount (or on a button click) hides as much of that latency as possible
 * behind whatever time the user spends reading Results before choosing to
 * see the benchmark.
 *
 * A plain module-level variable (not React state/context) is deliberate:
 * this cache needs to survive a client-side navigation from /results to
 * /report, which unmounts Results entirely -- a hook-scoped fetch would be
 * aborted/discarded on unmount. It is intentionally NOT persisted beyond
 * the page session (no localStorage) since a benchmark result has no
 * meaning outside "the run currently in router state" and would be
 * actively misleading if reused across different optimization runs.
 */
let cachedPromise: Promise<BenchmarkResponse> | null = null;

/**
 * Start (or return the in-flight/completed) benchmark request. Safe to
 * call multiple times -- e.g. once from Results.tsx on mount, again from
 * Report.tsx on mount -- since the SAME promise is returned rather than a
 * new request being fired each time, as long as neither `reset()` nor a
 * new browser session has intervened.
 */
export function prefetchBenchmark(): Promise<BenchmarkResponse> {
  if (!cachedPromise) {
    cachedPromise = runBenchmark({});
  }
  return cachedPromise;
}

/**
 * Discard the cached promise/result so the next `prefetchBenchmark()` call
 * starts a genuinely new request. Used by Report.tsx's "Retry" action after
 * a failed benchmark run -- otherwise a retry would just re-await the same
 * already-rejected promise.
 */
export function resetBenchmarkPrefetch(): void {
  cachedPromise = null;
}
