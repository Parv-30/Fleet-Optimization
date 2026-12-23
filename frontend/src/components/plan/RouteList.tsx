import { useId } from 'react';
import ShapeMark from '../ui/ShapeMark';
import { errorClass, hintClass } from './fieldClasses';
import type { RouteOptionsState, RouteSelection } from './useRouteOptions';

interface Props {
  origin: string;
  destination: string;
  route: RouteOptionsState;
}

/** The route options for the chosen ports, as a radio list. */
export default function RouteList({ origin, destination, route }: Props) {
  const name = useId();

  const choice = (value: RouteSelection, title: string, detail: string) => (
    <label
      key={value}
      className="relative flex min-h-14 cursor-pointer items-center gap-4 border-b border-border px-4 py-4 transition-colors duration-200 hover:bg-muted has-[:checked]:bg-muted"
    >
      <input
        type="radio"
        name={name}
        checked={route.selected === value}
        onChange={() => route.select(value)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="flex h-[18px] w-[18px] shrink-0 items-center justify-center border border-foreground peer-checked:[&>svg]:visible peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-[3px] peer-focus-visible:outline-ring"
      >
        <ShapeMark shape="square" size={10} className="invisible" />
      </span>
      <span className="min-w-0 flex-1 font-serif text-[19px] leading-snug text-foreground">{title}</span>
      <span className="shrink-0 text-right text-sm text-muted-foreground">{detail}</span>
    </label>
  );

  if (!route.loading && !route.error && !route.notice && route.options.length === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      {route.loading && (
        <p role="status" className={hintClass}>
          Finding routes from {origin} to {destination}…
        </p>
      )}
      {route.error && (
        <p role="alert" className={errorClass}>
          {route.error}
        </p>
      )}
      {route.notice && (
        <p role="status" className={errorClass}>
          {route.notice}
        </p>
      )}
      {route.options.length > 0 && (
        <div role="radiogroup" aria-label="Route option" className="border-t border-foreground">
          {route.options.length > 1 && choice('either', 'Compare all routes', `${route.options.length} routes`)}
          {route.options.map((opt, idx) =>
            choice(
              idx,
              `Via ${opt.via}`,
              `${opt.distance_km.toLocaleString(undefined, { maximumFractionDigits: 0 })} km`,
            ),
          )}
        </div>
      )}
    </div>
  );
}
