import { ArrowUpDown, Gauge, Navigation2, SlidersHorizontal } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FUEL_COLORS,
  FUEL_COLORS_DARK,
  OBJECTIVE_KEYS,
  OBJECTIVE_META,
  type FuelType,
  type ObjectiveKey,
  type OptimizationCandidate,
} from '../types';
import { computeObjectiveRanges, describeCandidate } from '../lib/reasoning';

interface ResultsCardListProps {
  candidates: OptimizationCandidate[];
  highlightedIndex?: number | null;
  onHighlight?: (index: number) => void;
  isDark?: boolean;
}

type SortKey = 'vessel' | ObjectiveKey;

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'operating_cost', label: 'Operating cost' },
  { key: 'fuel_consumption', label: 'Fuel consumption' },
  { key: 'lifecycle_ghg', label: 'Lifecycle GHG' },
  { key: 'reliability', label: 'Reliability' },
  { key: 'cargo_satisfaction', label: 'Cargo satisfaction' },
  { key: 'fleet_utilization', label: 'Fleet utilization' },
  { key: 'vessel', label: 'Vessel name' },
];

// The hero metric each card leads with, like a flight-search result leads
// with price. Operating cost is the most direct analogue to "price" here --
// a single dollar figure a fleet operator scans first -- so it gets the
// large/bold treatment; the rest become secondary stats.
const HERO_KEY: ObjectiveKey = 'operating_cost';
const SECONDARY_KEYS: ObjectiveKey[] = OBJECTIVE_KEYS.filter((key) => key !== HERO_KEY);

function getSortValue(candidate: OptimizationCandidate, key: SortKey): string | number {
  if (key === 'vessel') return candidate.vessel;
  return candidate.objectives[key];
}

function formatValue(value: number): string {
  return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export default function ResultsCardList({
  candidates,
  highlightedIndex = null,
  onHighlight,
  isDark = false,
}: ResultsCardListProps) {
  const [sort, setSort] = useState<{ key: SortKey; direction: 'asc' | 'desc' }>({
    key: HERO_KEY,
    direction: 'asc',
  });
  // Cards show only Vessel/Route/Fuel by default; hovering expands one
  // in place, moving away collapses it again -- UNLESS it's pinned (a
  // click toggles pin), which keeps it expanded regardless of hover state.
  // Kept separate from `highlightedIndex` (the Pareto-chart-highlight prop)
  // since expanding a card and highlighting it in the chart are distinct
  // actions -- "View in chart" inside the expanded view still drives that.
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [pinnedIndex, setPinnedIndex] = useState<number | null>(null);
  const cardRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const fuelColors = isDark ? FUEL_COLORS_DARK : FUEL_COLORS;

  const ranges = useMemo(() => computeObjectiveRanges(candidates), [candidates]);

  // Track original index alongside each candidate so highlighting/reasoning
  // survives re-sorting.
  const indexed = useMemo(
    () => candidates.map((c, originalIndex) => ({ c, originalIndex })),
    [candidates]
  );

  const sorted = useMemo(() => {
    const copy = [...indexed];
    copy.sort((a, b) => {
      const av = getSortValue(a.c, sort.key);
      const bv = getSortValue(b.c, sort.key);
      let cmp: number;
      if (typeof av === 'number' && typeof bv === 'number') {
        cmp = av - bv;
      } else {
        cmp = String(av).localeCompare(String(bv));
      }
      return sort.direction === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [indexed, sort]);

  useEffect(() => {
    if (highlightedIndex === null) return;
    const card = cardRefs.current.get(highlightedIndex);
    card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [highlightedIndex]);

  const handleSortChange = (key: SortKey) => {
    const meta = key === 'vessel' ? null : OBJECTIVE_META[key as ObjectiveKey];
    // Default direction follows "better first": minimize objectives sort
    // ascending, maximize objectives sort descending, vessel name sorts A-Z.
    const defaultDirection: 'asc' | 'desc' = meta ? (meta.direction === 'minimize' ? 'asc' : 'desc') : 'asc';
    setSort({ key, direction: defaultDirection });
  };

  const toggleDirection = () => {
    setSort((prev) => ({ ...prev, direction: prev.direction === 'asc' ? 'desc' : 'asc' }));
  };

  return (
    <section aria-labelledby="results-list-heading" className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="results-list-heading" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Candidate Results ({candidates.length})
        </h2>
        <div className="flex items-center gap-2">
          <label htmlFor="results-sort" className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <SlidersHorizontal size={13} aria-hidden="true" />
            Sort by
          </label>
          <select
            id="results-sort"
            value={sort.key}
            onChange={(e) => handleSortChange(e.target.value as SortKey)}
            className="cursor-pointer rounded-lg border border-border bg-background px-2 py-1.5 text-sm text-foreground transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-ring"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={toggleDirection}
            aria-label={`Toggle sort direction, currently ${sort.direction === 'asc' ? 'ascending' : 'descending'}`}
            title={sort.direction === 'asc' ? 'Ascending' : 'Descending'}
            className="flex cursor-pointer items-center gap-1 rounded-lg border border-border bg-background px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <ArrowUpDown size={13} aria-hidden="true" />
            {sort.direction === 'asc' ? 'Asc' : 'Desc'}
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {sorted.map(({ c, originalIndex }) => {
          const isHighlighted = highlightedIndex === originalIndex;
          const isPinned = pinnedIndex === originalIndex;
          const isExpanded = isPinned || hoveredIndex === originalIndex;
          const heroValue = c.objectives[HERO_KEY];
          const heroMeta = OBJECTIVE_META[HERO_KEY];

          return (
            <div
              key={`${c.vessel}-${c.route}-${c.speed}-${c.fuel}-${originalIndex}`}
              ref={(el) => {
                if (el) cardRefs.current.set(originalIndex, el);
                else cardRefs.current.delete(originalIndex);
              }}
              onMouseEnter={() => setHoveredIndex(originalIndex)}
              onMouseLeave={() => setHoveredIndex((prev) => (prev === originalIndex ? null : prev))}
              onClick={() => setPinnedIndex((prev) => (prev === originalIndex ? null : originalIndex))}
              role="button"
              tabIndex={0}
              aria-expanded={isExpanded}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setPinnedIndex((prev) => (prev === originalIndex ? null : originalIndex));
                }
              }}
              className={`group cursor-pointer rounded-xl border bg-card p-4 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg sm:p-5 ${
                isHighlighted ? 'border-accent ring-2 ring-accent/40' : 'border-border'
              }`}
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
                {/* Left: vessel/route/fuel identity -- always visible, this is
                    the minimal "which candidate is this" summary the user
                    should be able to scan across every card at a glance. */}
                <div className="flex min-w-0 flex-1 flex-col gap-1.5 lg:max-w-[280px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-lg font-extrabold text-foreground">{c.vessel}</h3>
                    <span
                      className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide"
                      style={{
                        color: fuelColors[c.fuel as FuelType],
                        backgroundColor: `${fuelColors[c.fuel as FuelType]}1F`,
                        border: `1px solid ${fuelColors[c.fuel as FuelType]}66`,
                      }}
                    >
                      {c.fuel}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Navigation2 size={13} aria-hidden="true" />
                      {c.route}
                    </span>
                    <span className="flex items-center gap-1 font-data">
                      <Gauge size={13} aria-hidden="true" />
                      {c.speed} kn
                    </span>
                  </div>
                  {!isExpanded && (
                    <p className="mt-1 text-xs font-medium text-muted-foreground/70">
                      Hover or click for cost, emissions &amp; reasoning
                    </p>
                  )}
                </div>

                {/* Middle + right: everything else, only on hover/pin -- kept
                    mounted (not conditionally rendered) so the expand is a
                    smooth height/opacity transition rather than a pop-in. */}
                <div
                  className={`grid flex-1 overflow-hidden transition-all duration-300 ease-out ${
                    isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 lg:opacity-0'
                  }`}
                >
                  <div className="min-h-0">
                    <div className="flex flex-col gap-5 border-t border-border pt-4 lg:flex-row lg:items-center lg:border-t-0 lg:border-y lg:py-0 lg:pt-0">
                      <div className="flex flex-1 flex-col gap-4 lg:border-x lg:border-border lg:px-7">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            {heroMeta.label}
                          </p>
                          <p className="font-data text-2xl font-black text-foreground sm:text-3xl">
                            ${formatValue(heroValue)}
                            <span className="ml-1 text-xs font-medium text-muted-foreground">{heroMeta.unit}</span>
                          </p>
                        </div>
                        {/* grid-cols-5 (not 2/3, which orphans a lone item on
                            its own row once 5 secondary metrics wrap) --
                            every metric gets an equal-width column, so the
                            row stays a single clean line at lg: instead of
                            leaving Reliability stranded with dead space next
                            to it, and wraps evenly to 2-3 per row on
                            narrower screens without ever leaving exactly one
                            orphaned item. */}
                        <dl className="grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-x-4">
                          {SECONDARY_KEYS.map((key) => (
                            <div key={key}>
                              <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                                {OBJECTIVE_META[key].label}
                              </dt>
                              <dd className="font-data text-base font-bold text-foreground">
                                {formatValue(c.objectives[key])}
                                <span className="ml-1 text-[11px] font-normal text-muted-foreground">
                                  {OBJECTIVE_META[key].unit}
                                </span>
                              </dd>
                            </div>
                          ))}
                        </dl>
                        <p className="text-sm italic text-muted-foreground">
                          {describeCandidate(c, ranges, candidates)}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center justify-end lg:pl-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onHighlight?.(originalIndex);
                          }}
                          aria-pressed={isHighlighted}
                          className={`w-full cursor-pointer rounded-lg px-5 py-2.5 text-sm font-semibold shadow-sm transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background lg:w-auto ${
                            isHighlighted
                              ? 'bg-accent text-accent-foreground'
                              : 'bg-brand-navy text-white hover:opacity-90'
                          }`}
                        >
                          {isHighlighted ? 'Highlighted in chart' : 'View in chart'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
