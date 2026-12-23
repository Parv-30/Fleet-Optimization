import { CloudSun, Globe } from 'lucide-react';
import { lazy, Suspense, useState, type ReactNode } from 'react';
import Tabs from '../ui/Tabs';
import ChunkBoundary from './ChunkBoundary';
import { hintClass } from './fieldClasses';
import type { RouteWeatherState } from './useRouteWeather';

// The charting library is only needed once the weather tab is opened.
const WeatherChart = lazy(() => import('../WeatherChart'));

interface Props {
  map: ReactNode;
  weather: RouteWeatherState;
  isDark: boolean;
}

type View = 'map' | 'weather';

export default function MapPanel({ map, weather, isDark }: Props) {
  const [view, setView] = useState<View>('map');
  return (
    <div className="min-w-0 rounded-xl border border-border bg-card px-3 pb-3 shadow-sm lg:sticky lg:top-4 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
      <Tabs<View>
        // The tab list scrolls sideways; stop its 1px overlap adding a vertical scrollbar.
        className="[&_[role=tablist]]:overflow-y-hidden"
        label="Route view"
        value={view}
        onChange={setView}
        tabs={[
          { id: 'map', label: 'Map', icon: <Globe size={15} aria-hidden="true" /> },
          { id: 'weather', label: 'Route weather', icon: <CloudSun size={15} aria-hidden="true" /> },
        ]}
      >
        {/* The globe stays mounted so switching tabs does not reload it. */}
        <div className={view === 'map' ? '' : 'hidden'}>
          <ChunkBoundary name="map">
            <Suspense fallback={<p className={`py-10 text-center ${hintClass}`}>Loading the globe…</p>}>{map}</Suspense>
          </ChunkBoundary>
          <p className={`mt-2 ${hintClass}`}>Click a port to set the origin or destination. Click it again to clear.</p>
        </div>
        {view === 'weather' &&
          (weather.samples.length > 0 ? (
            <ChunkBoundary name="weather chart">
              <Suspense fallback={<p className={`py-10 text-center ${hintClass}`}>Loading the chart…</p>}>
                <WeatherChart samples={weather.samples} isDark={isDark} />
              </Suspense>
            </ChunkBoundary>
          ) : (
            <p className={`py-10 text-center ${hintClass}`}>
              {weather.loading
                ? 'Loading live weather along the route…'
                : weather.error || 'Choose both ports to see live weather along the route.'}
            </p>
          ))}
      </Tabs>
    </div>
  );
}
