// Browser-side store of optimization runs, newest first. If localStorage is
// unavailable or full, runs are kept in memory for the rest of the session.
import type { OptimizationCandidate, OptimizationRequest } from '../types';

export interface Run {
  id: string;
  createdAt: string; // ISO 8601
  request: OptimizationRequest;
  candidates: OptimizationCandidate[];
}

export const MAX_RUNS = 20;
const STORAGE_KEY = 'qfleet-runs';

/** Set only while storage is refusing writes. */
let memory: Run[] | null = null;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

// Candidates are stored as arrays without key names, so that MAX_RUNS runs of
// several hundred options each fit in localStorage's quota.
type Row = [
  vessel: string,
  route: string,
  speed: number,
  fuel: OptimizationCandidate['fuel'],
  prediction: [number, number, number] | null, // fuel, cost, voyage time
  lifecycleGhg: number | null, // emission
  objectives: number[], // in OBJECTIVES order
  via?: string | null, // last and optional: older rows do not have it
];

const OBJECTIVES = [
  'fuel_consumption',
  'operating_cost',
  'lifecycle_ghg',
  'reliability',
  'cargo_satisfaction',
  'fleet_utilization',
] as const;

function pack({ vessel, route, via, speed, fuel, prediction: p, emission, objectives }: OptimizationCandidate): Row {
  const row: Row = [
    vessel,
    route,
    speed,
    fuel,
    p ? [p.fuel_consumption, p.operating_cost, p.voyage_time] : null,
    emission?.lifecycle_ghg ?? null,
    OBJECTIVES.map((key) => objectives[key]),
  ];
  if (via !== undefined) row.push(via);
  return row;
}

function unpack([vessel, route, speed, fuel, p, ghg, values, via]: Row): OptimizationCandidate {
  return {
    vessel,
    route,
    ...(via !== undefined && { via }),
    speed,
    fuel,
    prediction: p && { fuel_consumption: p[0], operating_cost: p[1], voyage_time: p[2] },
    emission: ghg === null ? null : { lifecycle_ghg: ghg },
    objectives: Object.fromEntries(
      OBJECTIVES.map((key, i) => [key, values[i]]),
    ) as unknown as OptimizationCandidate['objectives'],
  };
}

function parseRun(value: unknown): Run[] {
  if (
    !isObject(value) ||
    typeof value.id !== 'string' ||
    typeof value.createdAt !== 'string' ||
    !isObject(value.request) ||
    !Array.isArray(value.candidates) ||
    !value.candidates.every((row) => Array.isArray(row) && Array.isArray(row[6]))
  ) {
    return [];
  }
  return [{ ...(value as unknown as Run), candidates: (value.candidates as Row[]).map(unpack) }];
}

/** All saved runs, newest first. Unreadable entries are skipped. */
export function listRuns(): Run[] {
  if (memory) return memory;
  try {
    const data: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(data) ? data.flatMap(parseRun) : [];
  } catch {
    return [];
  }
}

export function getRun(id: string): Run | undefined {
  return listRuns().find((run) => run.id === id);
}

/** Stores a new run and returns it. Never throws. */
export function saveRun(request: OptimizationRequest, candidates: OptimizationCandidate[]): Run {
  const run: Run = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    request,
    candidates,
  };
  write([run, ...listRuns()].slice(0, MAX_RUNS));
  return run;
}

/** Removes a saved run. Never throws. */
export function deleteRun(id: string): void {
  write(listRuns().filter((run) => run.id !== id));
}

function write(runs: Run[]): void {
  // On a full quota, drop the oldest runs until the rest fit.
  for (let count = runs.length; count >= Math.min(1, runs.length); count--) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(runs.slice(0, count).map((r) => ({ ...r, candidates: r.candidates.map(pack) }))));
      memory = null;
      return;
    } catch {
      // try again with fewer runs
    }
  }
  memory = runs;
}
