import { useEffect, useState } from 'react';
import { ApiError, getRoutes } from '../../api';
import type { RouteOption } from '../../types';

export type RouteSelection = number | 'either';

interface Result {
  key: string;
  options: RouteOption[];
  error: string;
  selected: RouteSelection;
  notice: string;
}

const NONE: RouteOption[] = [];

const pairKey = (origin: string, destination: string) =>
  origin && destination ? JSON.stringify([origin, destination]) : '';

/**
 * Route options for a port pair. The result is tagged with its pair, so the
 * previous pair's options are never shown while new ones load.
 *
 * `saved` is a route picked in an earlier run; it is selected once its pair's
 * options arrive.
 */
export function useRouteOptions(
  origin: string,
  destination: string,
  saved?: { origin: string; destination: string; via?: string },
) {
  const key = pairKey(origin, destination);
  const [wanted, setWanted] = useState(() =>
    saved?.via ? { key: pairKey(saved.origin, saved.destination), via: saved.via } : null,
  );
  const [result, setResult] = useState<Result>({ key: '', options: NONE, error: '', selected: 'either', notice: '' });

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    getRoutes(origin, destination, controller.signal)
      .then((options) => {
        let selected: RouteSelection = options.length > 1 ? 'either' : 0;
        let notice = '';
        if (wanted?.key === key) {
          const index = options.findIndex((o) => o.via === wanted.via);
          if (index >= 0) selected = index;
          else notice = `The saved route via ${wanted.via} is no longer offered.`;
          setWanted(null);
        }
        setResult({ key, options, error: '', selected, notice });
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const error = err instanceof ApiError ? err.message : 'Could not compute a route for this port pair.';
        setResult({ key, options: NONE, error, selected: 'either', notice: '' });
      });
    return () => controller.abort();
    // `wanted` is read once per fetch; clearing it must not fetch again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, origin, destination]);

  const current = key !== '' && result.key === key;
  return {
    options: current ? result.options : NONE,
    error: current ? result.error : '',
    loading: key !== '' && !current,
    notice: current ? result.notice : '',
    /** True while a saved route pick is still waiting for its options. */
    restoring: !current && wanted !== null && wanted.key === key,
    selected: current ? result.selected : ('either' as RouteSelection),
    select: (selected: RouteSelection) => setResult((r) => ({ ...r, selected })),
  };
}

export type RouteOptionsState = ReturnType<typeof useRouteOptions>;
