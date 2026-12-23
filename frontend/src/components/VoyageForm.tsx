import { type FormEvent, type ReactNode, useState } from 'react';
import type { OptimizationRequest, Port } from '../types';
import { pageClass } from './ui/pageClass';
import AdvancedFields from './plan/AdvancedFields';
import MapPanel from './plan/MapPanel';
import RouteFields from './plan/RouteFields';
import RouteList from './plan/RouteList';
import RunBar from './plan/RunBar';
import SailingFields from './plan/SailingFields';
import VesselFields from './plan/VesselFields';
import WeatherFields from './plan/WeatherFields';
import {
  blockingProblem,
  buildRequest,
  currentProblem,
  searchSummary,
  type PlanFields,
  type RouteChoice,
  type WeatherValues,
} from './plan/planModel';
import type { PlanPrefill } from './plan/fromRequest';
import type { RouteOptionsState } from './plan/useRouteOptions';
import { useRouteWeather } from './plan/useRouteWeather';

interface VoyageFormProps {
  /** Page title and notices, shown above the fields. */
  heading: ReactNode;
  /** Starting values: the defaults, or a saved run's. */
  initial: PlanPrefill;
  onRun: (request: OptimizationRequest) => void;
  isLoading: boolean;
  submitError: string;
  ports: Port[];
  portsError: string;
  onRetryPorts: () => void;
  origin: string;
  destination: string;
  onOriginChange: (origin: string) => void;
  onDestinationChange: (destination: string) => void;
  route: RouteOptionsState;
  map: ReactNode;
}

export default function VoyageForm({
  heading,
  initial,
  onRun,
  isLoading,
  submitError,
  ports,
  portsError,
  onRetryPorts,
  origin,
  destination,
  onOriginChange,
  onDestinationChange,
  route,
  map,
}: VoyageFormProps) {
  const [fields, setFields] = useState<PlanFields>(initial.fields);
  const update = (patch: Partial<PlanFields>) => setFields((f) => ({ ...f, ...patch }));
  // What the user typed into the weather fields. A field not listed here shows
  // the live average for the current route.
  const [typed, setTyped] = useState<Partial<WeatherValues>>(initial.weather);

  const picked =
    route.selected !== 'either' && route.options.length >= 2 ? route.options[route.selected] : undefined;
  const choice: RouteChoice = { origin, destination, pickedVia: picked?.via, optionCount: route.options.length };
  const weather = useRouteWeather(origin, destination, picked?.via);

  const weatherValues: WeatherValues = {
    wind: typed.wind ?? weather.average?.wind_speed.toFixed(1) ?? '',
    wave: typed.wave ?? weather.average?.wave_height.toFixed(1) ?? '',
    temperature: typed.temperature ?? weather.average?.temperature.toFixed(1) ?? '',
    current: typed.current ?? weather.average?.current_speed.toFixed(1) ?? '',
  };

  // A run sent before a saved route pick is restored would silently drop it.
  const problem =
    blockingProblem(fields, weatherValues) || (route.restoring ? 'Restoring the saved route…' : '');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (problem || isLoading) return;
    onRun(buildRequest(fields, choice, weatherValues));
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className={pageClass}>
        <div className="grid grid-cols-1 items-start gap-14 lg:grid-cols-2 lg:gap-[72px]">
          <div className="flex min-w-0 flex-col gap-10">
            {heading}
            <div className="flex flex-col gap-4">
              <RouteFields
                ports={ports}
                portsError={portsError}
                onRetryPorts={onRetryPorts}
                origin={origin}
                destination={destination}
                onOriginChange={onOriginChange}
                onDestinationChange={onDestinationChange}
              />
              <RouteList origin={origin} destination={destination} route={route} />
            </div>
            <VesselFields fields={fields} update={update} />
            <SailingFields fields={fields} update={update} />
            <WeatherFields
              hasRoute={Boolean(origin && destination)}
              weather={weather}
              override={fields.weatherOverride}
              problem={currentProblem(fields, weatherValues)}
              onOverrideChange={update}
              values={weatherValues}
              onValueChange={(key, value) => setTyped((t) => ({ ...t, [key]: value }))}
            />
            <AdvancedFields fields={fields} update={update} />
          </div>
          <MapPanel map={map} weather={weather} />
        </div>
      </div>
      <RunBar summary={searchSummary(fields, choice)} problem={problem} error={submitError} isLoading={isLoading} />
    </form>
  );
}
