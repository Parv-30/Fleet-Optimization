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
}

type View = 'map' | 'weather';

export default function MapPanel({ map, weather }: Props) {
  const [view, setView] = useState<View>('map');
  return (
    <div className="min-w-0">
      <Tabs<View>
        // The tab list scrolls sideways; stop its 1px overlap adding a vertical scrollbar.
        className="[&_[role=tablist]]:overflow-y-hidden"
        label="Route view"
        value={view}
        onChange={setView}
        tabs={[
          { id: 'map', label: 'Map' },
          { id: 'weather', label: 'Route weather' },
        ]}
      >
        {/* The globe stays mounted so switching tabs does not reload it. */}
        <div className={view === 'map' ? '' : 'hidden'}>
          <ChunkBoundary name="map">
            <Suspense fallback={<p className={`py-10 text-center ${hintClass}`}>Loading the globe…</p>}>{map}</Suspense>
          </ChunkBoundary>
          <p className={`mt-4 text-center ${hintClass}`}>Click a port to set the origin or destination. Click it again to clear.</p>
        </div>
        {view === 'weather' &&
          (weather.samples.length > 0 ? (
            <ChunkBoundary name="weather chart">
              <Suspense fallback={<p className={`py-10 text-center ${hintClass}`}>Loading the chart…</p>}>
                <WeatherChart samples={weather.samples} />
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
