import { useId, useState } from 'react';
import { CartesianGrid, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts';
import { OBJECTIVE_META, type ObjectiveKey, type OptimizationCandidate, type OptimizationRequest } from '../../types';
import { TITLE_LABELS, type Decision } from '../../lib/reasoning';
import Panel from '../ui/Panel';
import ShapeMark from '../ui/ShapeMark';
import { TITLE_SHAPES } from './shapes';
import { arrivalFor, fuelText, routeName, speedText, unitOf, vesselName, withUnit } from './format';

interface TradeoffChartProps {
  candidates: OptimizationCandidate[];
  decision: Decision;
  request: OptimizationRequest;
  createdAt: string;
  selected: number;
  onSelect: (index: number) => void;
}

interface Point {
  x: number;
  y: number;
  index: number;
}

const selectClass =
  'min-h-11 cursor-pointer border bg-background px-3 py-2 text-[13px] text-foreground';

const axisNumber = (value: number) =>
  Math.abs(value) >= 10_000
    ? value.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 2 })
    : value.toLocaleString('en-US', { maximumFractionDigits: 3 });

function axisTitle(key: ObjectiveKey): string {
  const better = OBJECTIVE_META[key].direction === 'minimize' ? 'lower is better' : 'higher is better';
  return `${OBJECTIVE_META[key].label}${unitOf(key) ? `, ${unitOf(key)}` : ''} (${better})`;
}

export default function TradeoffChart({ candidates, decision, request, createdAt, selected, onSelect }: TradeoffChartProps) {
  const xId = useId();
  const yId = useId();
  const { varying, recommended } = decision;
  // Cost against emissions when both differ, otherwise whatever does.
  const preferred: ObjectiveKey[] = ['operating_cost', 'lifecycle_ghg', ...varying];
  const defaults = [...new Set(preferred.filter((key) => varying.includes(key)))];
  const [xKey, setXKey] = useState<ObjectiveKey>(defaults[0]);
  const [yKey, setYKey] = useState<ObjectiveKey>(defaults[1]);

  if (varying.length < 2) {
    return (
      <Panel title="Trade-off chart">
        <p className="text-sm text-muted-foreground">
          {candidates.length === 1
            ? 'There is only one option, so there is nothing to trade off.'
            : 'Fewer than two goals differ between these options, so there is nothing to plot against each other. See All options.'}
        </p>
      </Panel>
    );
  }

  const points: Point[] = candidates.map((c, index) => ({ x: c.objectives[xKey], y: c.objectives[yKey], index }));
  // Drawn last, so the titled, recommended and selected marks sit on top.
  const rank = (i: number) =>
    Number(decision.picks.some((p) => p.index === i)) + Number(i === recommended) + 4 * Number(i === selected);
  points.sort((a, b) => rank(a.index) - rank(b.index));

  const late = candidates.map((c) => arrivalFor(c, request, createdAt)?.onTime === false);
  const mark = (props: unknown) => {
    const { cx, cy, payload } = props as { cx: number; cy: number; payload: Point };
    const isSelected = payload.index === selected;
    const title = decision.picks.find((p) => p.index === payload.index)?.titles[0];
    const size = title === 'reliable' ? 18 : 14;
    return (
      <g className="cursor-pointer">
        {/* Larger invisible hit target. */}
        <circle cx={cx} cy={cy} r={12} fill="transparent" />
        {isSelected && (
          <rect x={cx - 13} y={cy - 13} width={26} height={26} fill="none" stroke="var(--color-foreground)" strokeWidth={1.5} />
        )}
        {title ? (
          <g transform={`translate(${cx - size / 2} ${cy - size / 2})`} color="var(--color-foreground)">
            <ShapeMark shape={TITLE_SHAPES[title]} size={size} />
          </g>
        ) : late[payload.index] ? (
          <path d={`M${cx - 4} ${cy - 4}l8 8M${cx + 4} ${cy - 4}l-8 8`} stroke="var(--color-destructive)" strokeWidth={2} />
        ) : (
          <circle cx={cx} cy={cy} r={4.5} fill="var(--color-card)" stroke="var(--color-muted-foreground)" strokeWidth={1.5} />
        )}
      </g>
    );
  };

  const picker = (id: string, label: string, value: ObjectiveKey, set: (key: ObjectiveKey) => void) => (
    <label htmlFor={id} className="flex items-center gap-2 text-[13px] text-muted-foreground">
      {label}
      <select id={id} value={value} onChange={(e) => set(e.target.value as ObjectiveKey)} className={selectClass}>
        {varying.map((key) => (
          <option key={key} value={key}>
            {OBJECTIVE_META[key].label}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <Panel
      title="Trade-off chart"
      description="Each point is one option. Select a point to compare it."
      actions={
        <>
          {picker(yId, 'Up', yKey, setYKey)}
          {picker(xId, 'Across', xKey, setXKey)}
        </>
      }
    >
      <p className="mb-3 text-[13px] font-medium text-muted-foreground">↑ {axisTitle(yKey)}</p>
      <div className="h-[340px] w-full sm:h-[420px]">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 14, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid stroke="var(--color-border)" />
            <XAxis
              type="number"
              dataKey="x"
              domain={['auto', 'auto']}
              tickFormatter={axisNumber}
              tick={{ fontSize: 11, fill: 'var(--color-muted-foreground)' }}
              stroke="var(--color-border)"
            />
            <YAxis
              type="number"
              dataKey="y"
              width={56}
              domain={['auto', 'auto']}
              tickFormatter={axisNumber}
              tick={{ fontSize: 11, fill: 'var(--color-muted-foreground)' }}
              stroke="var(--color-border)"
            />
            <Tooltip
              isAnimationActive={false}
              cursor={{ strokeDasharray: '3 3' }}
              content={({ active, payload }) => {
                const point = payload?.[0]?.payload as Point | undefined;
                if (!active || !point) return null;
                const c = candidates[point.index];
                const titles = decision.picks.find((p) => p.index === point.index)?.titles ?? [];
                return (
                  <div className="max-w-[260px] border border-foreground bg-card p-3 text-xs">
                    {titles.length > 0 && <p className="font-bold text-foreground">{titles.map((t) => TITLE_LABELS[t]).join(', ')}</p>}
                    <p className="font-semibold text-foreground">
                      {vesselName(c.vessel)} · {fuelText(c)} · {speedText(c.speed)}
                    </p>
                    <p className="text-muted-foreground">{routeName(c, request)}</p>
                    {late[point.index] && <p className="font-bold text-destructive">Misses the deadline</p>}
                    <p className="mt-1 font-data text-foreground">{withUnit(yKey, c.objectives[yKey])}</p>
                    <p className="font-data text-foreground">{withUnit(xKey, c.objectives[xKey])}</p>
                  </div>
                );
              }}
            />
            <Scatter
              data={points}
              shape={mark}
              isAnimationActive={false}
              onClick={(point: unknown) => {
                const index = (point as { payload?: Point }).payload?.index;
                if (index !== undefined) onSelect(index);
              }}
            />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-right text-[13px] font-medium text-muted-foreground">{axisTitle(xKey)} →</p>
      <ul aria-label="Legend" className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-muted-foreground">
        {decision.picks.flatMap(({ titles }) => titles).map((title) => {
          // A point with several titles is drawn with the first one's shape.
          const shown = decision.picks.find((p) => p.titles.includes(title))!.titles[0];
          return (
            <li key={title} className="flex items-center gap-2">
              <ShapeMark shape={TITLE_SHAPES[shown]} size={12} className="text-foreground" />
              {TITLE_LABELS[title]}
            </li>
          );
        })}
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="h-3.5 w-3.5 border border-foreground" />
          Selected
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full border-2 border-muted-foreground" />
          Other options
        </li>
        {late.some(Boolean) && (
          <li className="flex items-center gap-2">
            <span aria-hidden="true" className="font-bold text-destructive">
              ×
            </span>
            Misses the deadline
          </li>
        )}
      </ul>
    </Panel>
  );
}
