import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { OBJECTIVE_META, type OptimizationCandidate, type OptimizationRequest } from '../../types';
import { TITLE_LABELS, type Decision } from '../../lib/reasoning';
import Button from '../ui/Button';
import Panel from '../ui/Panel';
import {
  arrivalFor,
  formatObjective,
  fuelText,
  number,
  routeName,
  unitOf,
  vesselName,
  voyageHours,
} from './format';

interface OptionsTableProps {
  candidates: OptimizationCandidate[];
  decision: Decision;
  request: OptimizationRequest;
  createdAt: string;
  selected: number;
  onSelect: (index: number) => void;
}

const PAGE_SIZE = 25;

interface Column {
  id: string;
  label: string;
  unit?: string;
  sort: (c: OptimizationCandidate, index: number) => number | string;
  cell: (c: OptimizationCandidate) => string;
  /** Direction of the first click. */
  descendingFirst?: boolean;
}

export default function OptionsTable({ candidates, decision, request, createdAt, selected, onSelect }: OptionsTableProps) {
  const [sort, setSort] = useState({ id: 'balance', descending: false });
  const [page, setPage] = useState(0);

  const columns: Column[] = [
    {
      id: 'speed',
      label: 'Speed',
      unit: 'kn',
      sort: (c) => c.speed,
      cell: (c) => number(c.speed, 1),
    },
    ...decision.varying.map<Column>((key) => ({
      id: key,
      label: OBJECTIVE_META[key].label,
      unit: unitOf(key) || '0-1',
      sort: (c) => c.objectives[key],
      cell: (c) => formatObjective(key, c.objectives[key]),
      descendingFirst: OBJECTIVE_META[key].direction === 'maximize',
    })),
    {
      id: 'time',
      label: 'Voyage time',
      unit: 'days',
      // Options without a voyage time sort last.
      sort: (c) => voyageHours(c) ?? Number.MAX_VALUE,
      cell: (c) => {
        const hours = voyageHours(c);
        return hours === null ? '—' : number(hours / 24, 1);
      },
    },
  ];
  if (request.constraints?.delivery_deadline) {
    columns.push({
      id: 'deadline',
      label: 'Deadline',
      sort: (c) => arrivalFor(c, request, createdAt)?.time ?? Number.MAX_VALUE,
      cell: (c) => arrivalFor(c, request, createdAt)?.verdict ?? '—',
    });
  }

  const value =
    sort.id === 'balance'
      ? // Options that can be picked come first, then by distance.
        (_: OptimizationCandidate, index: number) =>
          decision.distance[index] + (decision.pool.includes(index) ? 0 : 1000)
      : sort.id === 'option'
        ? (c: OptimizationCandidate) => `${vesselName(c.vessel)} ${fuelText(c)}`
        : (columns.find((col) => col.id === sort.id) ?? columns[0]).sort;

  const order = useMemo(() => candidates.map((_, i) => i), [candidates]);
  const sorted = [...order].sort((a, b) => {
    const x = value(candidates[a], a);
    const y = value(candidates[b], b);
    const cmp = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
    return sort.descending ? -cmp : cmp;
  });

  const pages = Math.ceil(sorted.length / PAGE_SIZE);
  const rows = sorted.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const toggle = (id: string, descendingFirst = false) => {
    setSort((prev) => ({ id, descending: prev.id === id ? !prev.descending : descendingFirst }));
    setPage(0);
  };

  const header = (id: string, label: string, unit?: string, descendingFirst?: boolean) => {
    const active = sort.id === id;
    const Icon = !active ? ArrowUpDown : sort.descending ? ArrowDown : ArrowUp;
    return (
      <button
        type="button"
        onClick={() => toggle(id, descendingFirst)}
        className="flex cursor-pointer items-center gap-1 rounded text-left font-semibold hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span>
          {label}
          {unit && <span className="block font-normal">{unit}</span>}
        </span>
        <Icon size={12} className={active ? '' : 'opacity-40'} aria-hidden="true" />
      </button>
    );
  };
  const ariaSort = (id: string) => (sort.id !== id ? undefined : sort.descending ? 'descending' : 'ascending');

  return (
    <Panel
      title={`All options (${candidates.length})`}
      description={sort.id === 'balance' ? 'Ordered from most to least balanced.' : 'Select a column to sort.'}
      actions={
        sort.id !== 'balance' && (
          <Button variant="secondary" size="sm" onClick={() => toggle('balance')}>
            Order by balance
          </Button>
        )
      }
      padded={false}
    >
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b border-border">
              <th scope="col" aria-sort={ariaSort('option')} className="sticky left-0 z-10 bg-card px-3 py-2 text-left align-bottom">
                {header('option', 'Option')}
              </th>
              {columns.map((col) => (
                <th key={col.id} scope="col" aria-sort={ariaSort(col.id)} className="px-3 py-2 text-left align-bottom">
                  {header(col.id, col.label, col.unit, col.descendingFirst)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((index) => {
              const c = candidates[index];
              const titles = decision.picks.find((p) => p.index === index)?.titles ?? [];
              const isSelected = index === selected;
              return (
                <tr
                  key={index}
                  onClick={() => onSelect(index)}
                  className={`group cursor-pointer border-b border-border last:border-0 hover:bg-muted ${isSelected ? 'bg-muted' : ''}`}
                >
                  <th
                    scope="row"
                    className={`sticky left-0 z-10 border-l-4 px-3 py-2 text-left font-normal group-hover:bg-muted ${
                      isSelected ? 'border-l-accent bg-muted' : 'border-l-transparent bg-card'
                    }`}
                  >
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      className="w-36 cursor-pointer rounded text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-64"
                    >
                      <span className="block font-semibold text-foreground">
                        {vesselName(c.vessel)} · {fuelText(c)}
                      </span>
                      <span className="block text-xs text-muted-foreground">{routeName(c, request)}</span>
                      {arrivalFor(c, request, createdAt)?.onTime === false && (
                        <span className="block text-xs font-bold text-destructive">Misses the deadline</span>
                      )}
                      {titles.length > 0 && (
                        <span className="block text-xs font-bold text-accent">{titles.map((t) => TITLE_LABELS[t]).join(', ')}</span>
                      )}
                    </button>
                  </th>
                  {columns.map((col) => (
                    <td key={col.id} className={`px-3 py-2 text-foreground ${col.id === 'deadline' ? 'min-w-40' : 'font-data whitespace-nowrap'}`}>
                      {col.cell(c)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground">
          <p aria-live="polite">
            {page * PAGE_SIZE + 1}–{page * PAGE_SIZE + rows.length} of {sorted.length}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)} icon={<ChevronLeft size={14} aria-hidden="true" />}>
              Previous
            </Button>
            <Button variant="secondary" size="sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} icon={<ChevronRight size={14} aria-hidden="true" />}>
              Next
            </Button>
          </div>
        </div>
      )}
    </Panel>
  );
}
