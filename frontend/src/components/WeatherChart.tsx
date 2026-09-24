import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Wind, Waves, Thermometer } from 'lucide-react';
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

// Recharts sets SVG stroke/fill as literal attributes, so (per ParetoChart's
// precedent in this codebase) they don't pick up the `.dark` class's CSS
// custom-property swap the way border/text classes do -- pick the palette
// explicitly from the current theme rather than relying on `var(--color-*)`
// alone for the parts that must react correctly to theme changes at runtime.
const THEME = {
  light: {
    line: '#1E40AF', // matches FUEL_COLORS.diesel -- primary brand blue
    dot: '#1E40AF',
    grid: '#E2E8F0',
    axis: '#64748B',
  },
  dark: {
    line: '#60A5FA', // matches FUEL_COLORS_DARK.diesel
    dot: '#60A5FA',
    grid: '#334155',
    axis: '#94A3B8',
  },
};

type Metric = 'wind_speed' | 'wave_height' | 'temperature';

const METRIC_META: Record<Metric, { label: string; unit: string; icon: React.ReactNode }> = {
  wind_speed: { label: 'Wind speed', unit: 'm/s', icon: <Wind size={15} aria-hidden="true" /> },
  wave_height: { label: 'Wave height', unit: 'm', icon: <Waves size={15} aria-hidden="true" /> },
  temperature: { label: 'Temperature', unit: '°C', icon: <Thermometer size={15} aria-hidden="true" /> },
};

interface WeatherChartProps {
  samples: WeatherSample[];
  isDark?: boolean;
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

// Mirrors ParetoChart.tsx's CustomTooltip visual conventions exactly
// (rounded-lg border border-border bg-card p-3 text-xs shadow-lg, a bold
// headline row, a muted secondary line, values right where relevant) so
// the two charts' hover interactions feel like the same system.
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
    <div className="max-w-xs rounded-lg border border-border bg-card p-3 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-foreground">{row.waypoint}</p>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 font-data">
        <div className="contents">
          <dt className="text-muted-foreground">Value</dt>
          <dd className="text-right text-foreground">
            {row.value.toFixed(1)} {unit}
          </dd>
        </div>
      </dl>
      {row.errored && <p className="mt-1.5 text-muted-foreground">Fallback value — waypoint unreachable.</p>}
    </div>
  );
}

export default function WeatherChart({ samples, isDark = false }: WeatherChartProps) {
  const [day, setDay] = useState(0); // 0 = Day 1 ("Now"), 1..4 = forecast[0..3] (Day 2-5)
  const [metric, setMetric] = useState<Metric>('wind_speed');
  const palette = isDark ? THEME.dark : THEME.light;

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
  const currentDayLabel = day === 0 ? 'Now (current conditions)' : `Day ${day + 1} — ${dayLabel(samples[0], day)}`;

  // Outer card chrome mirrors ParetoChart.tsx's <section> exactly (same
  // rounded-xl/border-border/bg-card surface, p-3.5/p-4 padding scale, and
  // the xs uppercase muted-foreground section label) so the two charts on
  // this page read as one consistent "chart card" system, not two
  // different visual languages. Day/metric controls stay WeatherChart's
  // own simpler interaction model (no axis-swap dropdowns) -- only the
  // outer chrome and tooltip are unified with ParetoChart here.
  return (
    <section
      aria-labelledby="weather-chart-heading"
      className="rounded-xl border border-border bg-card p-3.5 shadow-sm sm:p-4"
    >
      <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="weather-chart-heading" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Weather Along Route
        </h2>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex items-center gap-1 rounded-lg border border-border bg-background p-1">
            <button
              type="button"
              onClick={() => setDay((d) => Math.max(0, d - 1))}
              disabled={day === 0}
              aria-label="Previous day"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <div className="flex" role="tablist" aria-label="Forecast day">
              {Array.from({ length: DAY_COUNT }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  role="tab"
                  aria-selected={day === i}
                  onClick={() => setDay(i)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-ring ${
                    day === i
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Day {i + 1}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setDay((d) => Math.min(DAY_COUNT - 1, d + 1))}
              disabled={day === DAY_COUNT - 1}
              aria-label="Next day"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-border bg-background p-1">
            {(Object.keys(METRIC_META) as Metric[]).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={metric === m}
                onClick={() => setMetric(m)}
                className={`flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-ring ${
                  metric === m
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {METRIC_META[m].icon}
                {METRIC_META[m].label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <p className="mb-2 text-sm text-muted-foreground">
        {meta.label} at each sampled waypoint — <span className="font-semibold text-foreground">{currentDayLabel}</span>
      </p>

      <div className="h-[280px] w-full sm:h-[340px] lg:h-[380px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 10, right: 20, bottom: 32, left: 10 }}>
            <CartesianGrid stroke={palette.grid} strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="index"
              tickFormatter={(v: number) => `${v}`}
              tick={{ fontSize: 11, fill: palette.axis }}
              stroke={palette.grid}
              label={{ value: 'Waypoint (route order)', position: 'bottom', offset: 8, fontSize: 12, fill: palette.axis }}
            />
            <YAxis
              tick={{ fontSize: 11, fill: palette.axis }}
              stroke={palette.grid}
              width={44}
              label={{ value: meta.unit, angle: -90, position: 'insideLeft', fontSize: 12, fill: palette.axis }}
            />
            <Tooltip content={<ChartTooltip unit={meta.unit} />} cursor={{ stroke: palette.grid, strokeDasharray: '3 3' }} />
            <Line
              type="monotone"
              dataKey="value"
              stroke={palette.line}
              strokeWidth={2.5}
              dot={{ r: 3.5, fill: palette.dot, strokeWidth: 0 }}
              activeDot={{ r: 5.5 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Hover a point to see the exact value at that waypoint. Switch days or metric above to see other slices
        of the same route.
      </p>
    </section>
  );
}
