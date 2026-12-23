// Turns a run's candidates into a decision: which goals actually differ, a
// balanced recommendation, the single-goal winners, and a plain-language reason.
// Everything is relative to the other options for the same voyage.
import {
  OBJECTIVE_KEYS,
  OBJECTIVE_META,
  type ObjectiveKey,
  type OptimizationCandidate,
  type OptimizationRequest,
} from '../types';
import { arrivalFor, formatObjective, voyageOf } from '../components/results/format';

export type Title = 'recommended' | 'cheapest' | 'greenest' | 'reliable';

export const TITLE_LABELS: Record<Title, string> = {
  recommended: 'Recommended',
  cheapest: 'Cheapest',
  greenest: 'Greenest',
  reliable: 'Most reliable',
};

const TITLE_GOALS: { title: Exclude<Title, 'recommended'>; key: ObjectiveKey }[] = [
  { title: 'cheapest', key: 'operating_cost' },
  { title: 'greenest', key: 'lifecycle_ghg' },
  { title: 'reliable', key: 'reliability' },
];

export interface Voyage {
  key: string;
  label: string;
  /** Positions of this voyage's options in the run's candidates. */
  indices: number[];
}

/**
 * Options for different port pairs are different voyages and are never ranked
 * against each other. A request with a port pair has exactly one.
 */
export function groupVoyages(candidates: OptimizationCandidate[], request: OptimizationRequest): Voyage[] {
  const { origin, destination } = request.constraints ?? {};
  if (origin && destination) {
    return [{ key: 'requested', label: `${origin} → ${destination}`, indices: candidates.map((_, i) => i) }];
  }
  const voyages = new Map<string, Voyage>();
  candidates.forEach((c, i) => {
    const { key, label } = voyageOf(c.route);
    const voyage = voyages.get(key) ?? { key, label, indices: [] };
    voyage.indices.push(i);
    voyages.set(key, voyage);
  });
  return [...voyages.values()];
}

/** none: no deadline; met: some option arrives in time; unknown: no voyage times. */
export type DeadlineStatus = 'none' | 'met' | 'missed' | 'unknown';

export interface Decision {
  /** Goals on which the options differ (as displayed). */
  varying: ObjectiveKey[];
  /** Goals on which every option is the same. */
  constant: ObjectiveKey[];
  deadline: DeadlineStatus;
  /** Options that can hold a title: the on-time ones when there are any. */
  pool: number[];
  /** Per option: distance to the pool's ideal point, 0 = best on every goal. */
  distance: number[];
  recommended: number;
  /** Options holding at least one title, the recommended one first. */
  picks: { index: number; titles: Title[] }[];
}

/** `value` is at least as good as every other one, for this goal's direction. */
function bestValue(values: number[], key: ObjectiveKey): number {
  const pick = OBJECTIVE_META[key].direction === 'minimize' ? Math.min : Math.max;
  return values.reduce((a, b) => pick(a, b));
}

/** Differences too small to show on screen do not count as a difference. */
function differs(values: number[], key: ObjectiveKey): boolean {
  const min = values.reduce((a, b) => Math.min(a, b));
  const max = values.reduce((a, b) => Math.max(a, b));
  return formatObjective(key, min) !== formatObjective(key, max);
}

/**
 * The recommendation, for the options of one voyage: among those that meet the
 * deadline (all of them if none does or there is none), scale every goal that
 * differs to 0 (best) to 1 (worst) and take the option closest (Euclidean) to
 * the all-zero ideal. Requires at least one candidate.
 */
export function decide(
  candidates: OptimizationCandidate[],
  request: OptimizationRequest,
  createdAt: string
): Decision {
  const all = candidates.map((_, i) => i);
  const arrivals = candidates.map((c) => arrivalFor(c, request, createdAt));
  const onTime = all.filter((i) => arrivals[i]?.onTime);
  let deadline: DeadlineStatus = 'none';
  if (!Number.isNaN(Date.parse(request.constraints?.delivery_deadline ?? ''))) {
    deadline = onTime.length ? 'met' : arrivals.some(Boolean) ? 'missed' : 'unknown';
  }
  const pool = deadline === 'met' ? onTime : all;

  const varying: ObjectiveKey[] = [];
  const constant: ObjectiveKey[] = [];
  const squared = candidates.map(() => 0);

  for (const key of OBJECTIVE_KEYS) {
    const values = candidates.map((c) => c.objectives[key]);
    (differs(values, key) ? varying : constant).push(key);
    const pooled = pool.map((i) => values[i]);
    if (!differs(pooled, key)) continue;
    const best = bestValue(pooled, key);
    const span = pooled.reduce((a, b) => Math.max(a, b)) - pooled.reduce((a, b) => Math.min(a, b));
    values.forEach((v, i) => {
      squared[i] += ((v - best) / span) ** 2;
    });
  }

  const distance = squared.map(Math.sqrt);
  const value = (i: number, key: ObjectiveKey) => candidates[i].objectives[key];
  const recommended = pool.reduce((a, b) => (distance[b] < distance[a] ? b : a));
  const picks: Decision['picks'] = [{ index: recommended, titles: ['recommended'] }];

  for (const { title, key } of TITLE_GOALS) {
    const pooled = pool.map((i) => value(i, key));
    if (!differs(pooled, key)) continue;
    const best = formatObjective(key, bestValue(pooled, key));
    // Ties go to the most balanced option; for reliability, to the cheapest.
    const index = pool
      .filter((i) => formatObjective(key, value(i, key)) === best)
      .reduce((a, b) => {
        const cost = title === 'reliable' ? value(b, 'operating_cost') - value(a, 'operating_cost') : 0;
        return (cost || distance[b] - distance[a]) < 0 ? b : a;
      });
    const existing = picks.find((p) => p.index === index);
    if (existing) existing.titles.push(title);
    else picks.push({ index, titles: [title] });
  }

  return { varying, constant, deadline, pool, distance, recommended, picks };
}

export function percent(fraction: number): string {
  const value = Math.abs(fraction) * 100;
  return value < 1 ? 'less than 1%' : `${Math.round(value)}%`;
}

function ordinal(n: number): string {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${suffix}`;
}

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/** Below these, an index score is a weakness however it ranks. */
const LOW: Partial<Record<ObjectiveKey, number>> = {
  reliability: 0.8,
  cargo_satisfaction: 0.5,
  fleet_utilization: 0.5,
};

export function isLow(key: ObjectiveKey, value: number): boolean {
  return value < (LOW[key] ?? -Infinity);
}

const PLAIN: Record<ObjectiveKey, string> = {
  fuel_consumption: 'fuel use',
  operating_cost: 'cost',
  lifecycle_ghg: 'emissions',
  reliability: 'reliability',
  cargo_satisfaction: 'cargo satisfaction',
  fleet_utilization: 'fleet utilization',
};

export interface Reason {
  /** What the comparison is against. */
  scope: string;
  wins: string[];
  gives: string[];
}

/** What the option at `index` wins and gives up, with real numbers. */
export function explain(candidates: OptimizationCandidate[], decision: Decision, index: number): Reason {
  const pool = decision.pool.map((i) => candidates[i]);
  const n = pool.length;
  const option = candidates[index];
  const kind = decision.deadline === 'met' ? 'on-time options' : 'options';
  const wins: string[] = [];
  const gives: string[] = [];
  const notBest: string[] = [];

  for (const key of OBJECTIVE_KEYS) {
    const value = option.objectives[key];
    const shown = formatObjective(key, value);
    if (isLow(key, value)) {
      gives.push(`low ${PLAIN[key]} (${shown})`);
      continue;
    }
    const values = pool.map((c) => c.objectives[key]);
    if (!differs(values, key)) continue;
    const lower = OBJECTIVE_META[key].direction === 'minimize';
    if (formatObjective(key, bestValue(values, key)) !== shown) notBest.push(PLAIN[key]);
    const average = mean(values);
    if (formatObjective(key, average) === shown) continue;
    const better = lower ? value < average : value > average;
    const place =
      1 + values.filter((v) => (lower ? v < value : v > value) && formatObjective(key, v) !== shown).length;
    const gap = average === 0 ? '' : percent((value - average) / average);
    let text: string;
    if (key === 'operating_cost') text = `${gap} ${better ? 'cheaper' : 'more expensive'} than average`;
    else if (key === 'fuel_consumption') text = `${gap} ${better ? 'less' : 'more'} fuel than average`;
    else if (key === 'lifecycle_ghg') {
      if (!better) text = `emissions ${gap} above average`;
      else if (place === 1) text = 'the lowest emissions';
      else text = `${ordinal(place)} lowest emissions`;
    } else {
      const word = !better ? 'lower' : place === 1 ? 'the highest' : 'above-average';
      text = `${word} ${PLAIN[key]} (${shown})`;
    }
    (better ? wins : gives).push(text);
  }

  if (gives.length === 0 && notBest.length > 0) gives.push(`not the best on ${notBest.join(', ')}`);

  let scope = `Compared with the average of ${n} ${kind}:`;
  if (n === 1) {
    scope =
      decision.deadline === 'met' && candidates.length > 1
        ? 'This is the only option that arrives on time.'
        : 'This is the only option returned for this voyage.';
  } else if (wins.length + gives.length === 0) {
    scope = `All ${n} ${kind} score the same on every goal.`;
  }
  return { scope, wins, gives };
}

/** Why a goal is the same for every option, as far as the run's data shows. */
export function whyConstant(
  key: ObjectiveKey,
  candidates: OptimizationCandidate[],
  cargoTonnes: number | null | undefined
): string {
  if (key === 'cargo_satisfaction' || key === 'fleet_utilization') {
    if (cargoTonnes == null) return 'no cargo weight was entered, so every ship is assumed equally full';
    if (new Set(candidates.map((c) => c.vessel)).size === 1) return 'every option uses the same ship with the same cargo';
    return 'the cargo gives every ship here the same score';
  }
  if (key === 'reliability') return 'no option’s speed adds a weather or lateness penalty the others avoid';
  return 'every option came out with the same value';
}
