import { useEffect, useMemo, useState } from 'react';
import { ApiError, getWeather } from '../../api';
import type { CurrentWeather, WeatherSample } from '../../types';

const NONE: WeatherSample[] = [];

/** Live weather along the route (the picked option, if any), tagged by route. */
export function useRouteWeather(origin: string, destination: string, via?: string) {
  const key = origin && destination ? JSON.stringify([origin, destination, via ?? null]) : '';
  const [result, setResult] = useState({ key: '', samples: NONE, error: '' });

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    getWeather(origin, destination, controller.signal, via)
      .then((samples) => setResult({ key, samples, error: '' }))
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const error = err instanceof ApiError ? err.message : 'Could not load live weather for this route.';
        setResult({ key, samples: NONE, error });
      });
    return () => controller.abort();
  }, [key, origin, destination, via]);

  const current = key !== '' && result.key === key;
  const samples = current ? result.samples : NONE;

  // Simple average of current conditions across the reachable waypoints.
  const average = useMemo<CurrentWeather | null>(() => {
    const usable = samples.filter((s) => !s.error);
    const from = usable.length > 0 ? usable : samples;
    if (from.length === 0) return null;
    const avg = (pick: (w: CurrentWeather) => number) =>
      from.reduce((total, s) => total + pick(s.current), 0) / from.length;
    return {
      temperature: avg((w) => w.temperature),
      wind_speed: avg((w) => w.wind_speed),
      wave_height: avg((w) => w.wave_height),
      current_speed: avg((w) => w.current_speed),
    };
  }, [samples]);

  return { samples, average, loading: key !== '' && !current, error: current ? result.error : '' };
}

export type RouteWeatherState = ReturnType<typeof useRouteWeather>;
