import { Loader2 } from 'lucide-react';
import { CURRENT_LIMIT, type PlanFields, type WeatherValues } from './planModel';
import { Field, Group } from './Field';
import { errorClass, hintClass, inputClass } from './fieldClasses';
import type { RouteWeatherState } from './useRouteWeather';

interface Props {
  hasRoute: boolean;
  weather: RouteWeatherState;
  override: boolean;
  /** Why the manual current is out of bounds, or ''. */
  problem: string;
  onOverrideChange: (update: Pick<PlanFields, 'weatherOverride'>) => void;
  values: WeatherValues;
  onValueChange: (key: keyof WeatherValues, value: string) => void;
}

const INPUTS: { key: keyof WeatherValues; label: string; min?: number }[] = [
  { key: 'wind', label: 'Wind (m/s)', min: 0 },
  { key: 'wave', label: 'Wave height (m)', min: 0 },
  { key: 'temperature', label: 'Temperature (°C)' },
  { key: 'current', label: `Current (±${CURRENT_LIMIT} kn, + following)` },
];

export default function WeatherFields({ hasRoute, weather, override, problem, onOverrideChange, values, onValueChange }: Props) {
  const { average, loading, error, samples } = weather;
  return (
    <Group title="Weather">
      {!hasRoute && !override && (
        <p className={hintClass}>
          Typical moderate conditions are assumed. Choose both ports to use live weather along the route.
        </p>
      )}
      {loading && (
        <p role="status" className={`flex items-center gap-2 ${hintClass}`}>
          <Loader2 size={14} className="animate-spin" aria-hidden="true" />
          Loading live weather along the route…
        </p>
      )}
      {error && (
        <p role="alert" className={errorClass}>
          {error}
        </p>
      )}
      {average && !override && (
        <p className={hintClass}>
          Live route average now:{' '}
          <span className="font-data text-foreground">
            wind {average.wind_speed.toFixed(1)} m/s, waves {average.wave_height.toFixed(1)} m,{' '}
            {average.temperature.toFixed(1)} °C
          </span>
          . Fetched again when you run.
          {samples.some((s) => s.error) && ' Some points could not be reached and use fallback values.'}
        </p>
      )}

      <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-foreground">
        <input
          type="checkbox"
          checked={override}
          onChange={(e) => onOverrideChange({ weatherOverride: e.target.checked })}
          className="h-4 w-4 cursor-pointer accent-accent"
        />
        Enter weather myself
      </label>
      {override && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {INPUTS.map(({ key, label, min }) => (
              <Field key={key} label={label}>
                {(id) => (
                  <input
                    id={id}
                    type="number"
                    min={min}
                    step="any"
                    value={values[key]}
                    onChange={(e) => onValueChange(key, e.target.value)}
                    aria-invalid={key === 'current' && problem !== ''}
                    className={`font-data ${inputClass}`}
                  />
                )}
              </Field>
            ))}
          </div>
          {problem && (
            <p role="alert" className={errorClass}>
              {problem}
            </p>
          )}
          <p className={hintClass}>
            {average
              ? 'Filled from the live route average. Edit any value to fix it.'
              : 'Blank fields are left to the service.'}
          </p>
        </>
      )}
    </Group>
  );
}
