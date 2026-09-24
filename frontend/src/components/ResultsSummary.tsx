import {
  Fuel,
  DollarSign,
  Leaf,
  ShieldCheck,
  Package,
  Gauge,
  Target,
  ArrowDown,
  ArrowUp,
  type LucideIcon,
} from 'lucide-react';
import { useMemo } from 'react';
import { OBJECTIVE_KEYS, OBJECTIVE_META, type ObjectiveKey, type OptimizationCandidate } from '../types';
import { computeObjectiveRanges, computeQuickPicks } from '../lib/reasoning';

// One icon + accent color per objective, so the 6 tiles read as 6 distinct
// signals at a glance instead of uniform identical boxes -- the same
// scannable-by-color idea the fuel-type badges use on the candidate cards
// below. Colors picked to stay legible as text/icon accents against the
// navy tile background (checked >= 4.5:1 against bg-white/10 over navy).
const OBJECTIVE_ICON: Record<ObjectiveKey, LucideIcon> = {
  fuel_consumption: Fuel,
  operating_cost: DollarSign,
  lifecycle_ghg: Leaf,
  reliability: ShieldCheck,
  cargo_satisfaction: Package,
  fleet_utilization: Gauge,
};

const OBJECTIVE_ACCENT: Record<ObjectiveKey, string> = {
  fuel_consumption: '#FB923C', // orange-400
  operating_cost: '#38BDF8', // sky-400 (accent)
  lifecycle_ghg: '#4ADE80', // green-400
  reliability: '#A78BFA', // violet-400
  cargo_satisfaction: '#FBBF24', // amber-400
  fleet_utilization: '#F472B6', // pink-400
};

interface ResultsSummaryProps {
  candidates: OptimizationCandidate[];
  onHighlight: (index: number) => void;
  highlightedIndex: number | null;
}

/**
 * At-a-glance data-driven overview shown above the chart/table: a compact
 * per-objective min/max range row (answers "3 candidates found: cost ranges
 * $X-$Y...") plus a row of "best for X" quick-pick chips that jump straight
 * to a fast starting point for a specific priority -- since a real Pareto
 * front has no single "best", but operators still want one.
 */
export default function ResultsSummary({ candidates, onHighlight, highlightedIndex }: ResultsSummaryProps) {
  const ranges = useMemo(() => computeObjectiveRanges(candidates), [candidates]);
  const quickPicks = useMemo(() => computeQuickPicks(candidates, ranges), [candidates, ranges]);

  if (candidates.length === 0) return null;

  return (
    <section
      aria-labelledby="results-summary-heading"
      className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7"
    >
      <h2 id="results-summary-heading" className="mb-4 text-sm font-bold uppercase tracking-widest text-muted-foreground">
        {candidates.length} candidate{candidates.length === 1 ? '' : 's'} found
      </h2>

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {OBJECTIVE_KEYS.map((key) => {
          const r = ranges[key];
          const meta = OBJECTIVE_META[key];
          const Icon = OBJECTIVE_ICON[key];
          const accent = OBJECTIVE_ACCENT[key];
          const DirIcon = meta.direction === 'minimize' ? ArrowDown : ArrowUp;
          return (
            <div
              key={key}
              className="relative overflow-hidden rounded-xl bg-muted/60 px-3.5 py-3"
              style={{ boxShadow: `inset 0 0 0 1px ${accent}40` }}
            >
              <div className="mb-1.5 flex items-center justify-between">
                <span
                  className="flex h-6 w-6 items-center justify-center rounded-md"
                  style={{ backgroundColor: `${accent}1F`, color: accent }}
                >
                  <Icon size={13} aria-hidden="true" />
                </span>
                <span
                  className="flex items-center gap-0.5 text-muted-foreground/70"
                  title={meta.direction === 'minimize' ? 'Lower is better' : 'Higher is better'}
                >
                  <DirIcon size={11} aria-hidden="true" />
                </span>
              </div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{meta.label}</p>
              <p className="font-data text-xl font-black leading-tight text-foreground sm:text-2xl">
                {r.min.toLocaleString(undefined, { maximumFractionDigits: 1 })}
                {' – '}
                {r.max.toLocaleString(undefined, { maximumFractionDigits: 1 })}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-muted-foreground">{meta.unit}</p>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
          <Target size={15} aria-hidden="true" />
          Quick picks:
        </span>
        {quickPicks.map((pick) => (
          <button
            key={pick.key}
            type="button"
            onClick={() => onHighlight(pick.candidateIndex)}
            aria-pressed={highlightedIndex === pick.candidateIndex}
            className={`cursor-pointer rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-ring ${
              highlightedIndex === pick.candidateIndex
                ? 'border-accent bg-accent text-white'
                : 'border-border bg-background text-foreground hover:bg-muted'
            }`}
          >
            {pick.label}
          </button>
        ))}
        {highlightedIndex !== null && (
          <button
            type="button"
            onClick={() => onHighlight(-1)}
            className="cursor-pointer rounded-lg px-2.5 py-2 text-sm font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
          >
            Clear highlight
          </button>
        )}
      </div>
    </section>
  );
}
