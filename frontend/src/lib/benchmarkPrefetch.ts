import { runBenchmark } from '../api';
import type { BenchmarkResponse } from '../types';

// The benchmark takes a minute or more and does not depend on the run, so one
// request is shared by every report view for the rest of the page session.
let cachedPromise: Promise<BenchmarkResponse> | null = null;

/** Starts the benchmark, or returns the request already made. */
export function prefetchBenchmark(): Promise<BenchmarkResponse> {
  cachedPromise ??= runBenchmark({});
  return cachedPromise;
}

/** Drops the cached request, so the next call sends a new one. */
export function resetBenchmarkPrefetch(): void {
  cachedPromise = null;
}
