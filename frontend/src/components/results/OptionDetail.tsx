import { OBJECTIVE_META, type OptimizationCandidate, type OptimizationRequest } from '../../types';
import { percent, TITLE_LABELS, type Decision } from '../../lib/reasoning';
import Button from '../ui/Button';
import Panel from '../ui/Panel';
import {
  arrivalFor,
  durationText,
  formatObjective,
  fuelText,
  number,
  routeName,
  speedText,
  vesselCapacity,
  vesselName,
  voyageHours,
  withUnit,
} from './format';

interface OptionDetailProps {
  candidates: OptimizationCandidate[];
  decision: Decision;
  request: OptimizationRequest;
  createdAt: string;
  selected: number;
  onSelect: (index: number) => void;
}

interface Row {
  label: string;
  value: (c: OptimizationCandidate) => string;
  /** Difference of the selected option against the recommended one. */
  change?: (selected: OptimizationCandidate, base: OptimizationCandidate) => string;
}

function relative(a: number, b: number, less: string, more: string): string {
  if (a === b || b === 0) return 'Same';
  return `${percent((a - b) / b)} ${a < b ? less : more}`;
}

export default function OptionDetail({ candidates, decision, request, createdAt, selected, onSelect }: OptionDetailProps) {
  const option = candidates[selected];
  const base = candidates[decision.recommended];
  const comparing = selected !== decision.recommended;
  const titles = decision.picks.find((p) => p.index === selected)?.titles ?? [];

  const rows: Row[] = [
    {
      label: 'Vessel',
      value: (c) => [vesselName(c.vessel), vesselCapacity(c.vessel)].filter(Boolean).join(', '),
    },
    { label: 'Route', value: (c) => routeName(c, request) },
    { label: 'Fuel', value: fuelText },
    { label: 'Speed', value: (c) => speedText(c.speed) },
    ...decision.varying.map<Row>((key) => ({
      label: OBJECTIVE_META[key].label,
      value: (c) => withUnit(key, c.objectives[key]),
      change: (a, b) => {
        const [x, y] = [a.objectives[key], b.objectives[key]];
        if (formatObjective(key, x) === formatObjective(key, y)) return 'Same';
        if (OBJECTIVE_META[key].unit === '0-1 index') {
          return `${formatObjective(key, Math.abs(x - y))} ${x > y ? 'higher' : 'lower'}`;
        }
        return relative(x, y, 'lower', 'higher');
      },
    })),
    {
      label: 'Voyage time',
      value: (c) => durationText(voyageHours(c)),
      change: (a, b) => {
        const [x, y] = [voyageHours(a), voyageHours(b)];
        if (x === null || y === null) return '—';
        const hours = Math.round(Math.abs(x - y));
        return hours === 0 ? 'Same' : `${number(hours)} h ${x < y ? 'faster' : 'slower'}`;
      },
    },
  ];
  if (request.constraints?.delivery_deadline) {
    rows.push({
      label: 'Deadline',
      value: (c) => arrivalFor(c, request, createdAt)?.verdict ?? 'Cannot tell',
      change: (a, b) => {
        const [x, y] = [arrivalFor(a, request, createdAt), arrivalFor(b, request, createdAt)];
        if (!x || !y) return '—';
        if (x.onTime === y.onTime) return x.onTime ? 'Both on time' : 'Both late';
        return x.onTime ? 'On time, unlike recommended' : 'Late, unlike recommended';
      },
    });
  }

  const cell = 'px-4 py-4 align-top text-left first:pl-5 sm:first:pl-8';

  return (
    <Panel
      title={comparing ? 'Selected option compared with the recommended one' : 'Recommended option in detail'}
      description={
        comparing
          ? titles.map((t) => TITLE_LABELS[t]).join(', ') || undefined
          : 'Pick another option from the cards, chart or table to compare.'
      }
      actions={
        comparing && (
          <Button variant="secondary" size="sm" onClick={() => onSelect(decision.recommended)}>
            Back to recommended
          </Button>
        )
      }
      padded={false}
    >
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead className={comparing ? '' : 'sr-only'}>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th scope="col" className={cell}>
                <span className="sr-only">Measure</span>
              </th>
              <th scope="col" className={cell}>
                {comparing ? 'Selected' : 'Value'}
              </th>
              {comparing && (
                <>
                  <th scope="col" className={cell}>
                    Recommended
                  </th>
                  <th scope="col" className={`${cell} hidden sm:table-cell`}>
                    Selected is
                  </th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-b border-border last:border-0">
                <th scope="row" className={`${cell} font-medium text-muted-foreground`}>
                  {row.label}
                </th>
                <td className={`${cell} text-foreground`}>
                  {row.value(option)}
                  {/* The difference column has no room on a phone. */}
                  {comparing && row.change && (
                    <span className="block text-xs text-muted-foreground sm:hidden">{row.change(option, base)}</span>
                  )}
                </td>
                {comparing && (
                  <>
                    <td className={`${cell} text-muted-foreground`}>{row.value(base)}</td>
                    <td className={`${cell} hidden font-semibold text-foreground sm:table-cell`}>
                      {row.change?.(option, base) ?? (row.value(option) === row.value(base) ? 'Same' : 'Different')}
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
