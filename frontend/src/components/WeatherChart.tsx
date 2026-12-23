import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { WeatherSample } from '../types';
import SegmentedControl from './ui/SegmentedControl';

// CSS variables, so the chart follows the theme.
const PALETTE = {
  line: 'var(--color-foreground)',
  grid: 'var(--color-border)',
  axis: 'var(--color-muted-foreground)',
};

type Metric = 'wind_speed' | 'wave_height' | 'temperature';

const METRIC_META: Record<Metric, { label: string; unit: string }> = {
  wind_speed: { label: 'Wind speed', unit: 'm/s' },
  wave_height: { label: 'Wave height', unit: 'm' },
  temperature: { label: 'Temperature', unit: '°C' },
};

interface WeatherChartProps {
  samples: WeatherSample[];
}

interface ChartRow {
  waypoint: string;
  index: number;
  value: number;
  errored: boolean;
}

// Day 1 = "current conditions" (the sample's `current` block, i.e. "now"),
// Day 2-5 = `forecast[0..3]` (the next four days of the 5-day forecast).
// This mirrors the distinct "current conditions" vs. "5-day forecast" labels
// the averaged display already used above this chart -- Day 1 is NOT the
// same thing as forecast[0], it's `current`, kept as its own semantic here.
const DAY_COUNT = 5;

function valueFor(sample: WeatherSample, day: number, metric: Metric): number | null {
  if (day === 0) {
    // Day 1: current conditions ("now").
    if (metric === 'wind_speed') return sample.current.wind_speed;
    if (metric === 'wave_height') return sample.current.wave_height;
    return sample.current.temperature;
  }
  // Day 2-5: forecast[0..3].
  const f = sample.forecast[day - 1];
  if (!f) return null;
  if (metric === 'wind_speed') return f.wind_speed_max;
  if (metric === 'wave_height') return f.wave_height_max;
  // Forecast only carries temp_max/temp_min -- use the midpoint as the
  // single plotted temperature value for that day.
  return (f.temp_max + f.temp_min) / 2;
}

function dayLabel(sample: WeatherSample | undefined, day: number): string {
  if (day === 0) return 'Now';
  const f = sample?.forecast[day - 1];
  return f?.date ?? `Day ${day + 1}`;
}

interface TooltipPayloadItem {
  payload: ChartRow;
}

function ChartTooltip({
  active,
  payload,
  unit,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  unit: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  return (
    <div className="max-w-xs border border-foreground bg-card p-3 text-xs">
      <p className="mb-1 font-semibold text-foreground">{row.waypoint}</p>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 font-data">
        <div className="contents">
          <dt className="text-muted-foreground">Value</dt>
          <dd className="text-right text-foreground">
            {row.value.toFixed(1)} {unit}
          </dd>
        </div>
      </dl>
      {row.errored && <p className="mt-1.5 text-muted-foreground">Fallback value: waypoint unreachable.</p>}
    </div>
  );
}

export default function WeatherChart({ samples }: WeatherChartProps) {
  const [day, setDay] = useState(0); // 0 = Day 1 ("Now"), 1..4 = forecast[0..3] (Day 2-5)
  const [metric, setMetric] = useState<Metric>('wind_speed');

  const rows = useMemo<ChartRow[]>(
    () =>
      samples.map((s, i) => {
        const v = valueFor(s, day, metric);
        return {
          waypoint: `Waypoint ${i + 1}`,
          index: i + 1,
          value: v ?? 0,
          errored: Boolean(s.error) || v === null,
        };
      }),
    [samples, day, metric]
  );

  const meta = METRIC_META[metric];
  const currentDayLabel = day === 0 ? 'Now (current conditions)' : `Day ${day + 1}, ${dayLabel(samples[0], day)}`;

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4">
        <SegmentedControl
          className="[&_span]:min-w-16"
          label="Forecast day"
          value={String(day)}
          onChange={(v) => setDay(Number(v))}
          options={Array.from({ length: DAY_COUNT }, (_, i) => ({
            value: String(i),
            label: i === 0 ? 'Now' : `Day ${i + 1}`,
          }))}
        />
        <SegmentedControl<Metric>
          label="Measure"
          value={metric}
          onChange={setMetric}
          options={(Object.keys(METRIC_META) as Metric[]).map((m) => ({
            value: m,
            label: METRIC_META[m].label,
          }))}
        />
      </div>

      <p className="mb-3 text-sm text-muted-foreground">
        {meta.label} · <span className="font-medium text-foreground">{currentDayLabel}</span>
      </p>

      <div className="h-[260px] w-full sm:h-[300px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 10, right: 20, bottom: 32, left: 10 }}>
            <CartesianGrid stroke={PALETTE.grid} vertical={false} />
            <XAxis
              dataKey="index"
              tickFormatter={(v: number) => `${v}`}
              tick={{ fontSize: 11, fill: PALETTE.axis }}
              stroke={PALETTE.grid}
              label={{ value: 'Waypoint (route order)', position: 'bottom', offset: 8, fontSize: 12, fill: PALETTE.axis }}
            />
            <YAxis
              tick={{ fontSize: 11, fill: PALETTE.axis }}
              stroke={PALETTE.grid}
              width={44}
              label={{ value: meta.unit, angle: -90, position: 'insideLeft', fontSize: 12, fill: PALETTE.axis }}
            />
            <Tooltip content={<ChartTooltip unit={meta.unit} />} cursor={{ stroke: PALETTE.grid, strokeDasharray: '3 3' }} />
            <Line
              type="monotone"
              dataKey="value"
              stroke={PALETTE.line}
              strokeWidth={2}
              dot={{ r: 3.5, fill: PALETTE.line, strokeWidth: 0 }}
              activeDot={{ r: 5.5 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {samples.length} point{samples.length === 1 ? '' : 's'} along the route, in travel order. Hover or tap for values.
      </p>
    </div>
  );
}
