import { useEffect, useMemo, useRef, useState } from 'react';
import Globe, { type GlobeMethods } from 'react-globe.gl';
import type { Port, RouteOption } from '../types';
import { buttonClass } from './ui/buttonClass';

// Textures shipped with three-globe. The canvas is shown in grayscale.
const GLOBE_TEXTURE_URL = '//unpkg.com/three-globe/example/img/earth-blue-marble.jpg';
const GLOBE_BUMP_URL = '//unpkg.com/three-globe/example/img/earth-topology.png';

const UNSELECTED_POINT = '#a8a8a8';
const MARK = '#ffffff';

type PortRole = 'origin' | 'destination';

interface GlobePort extends Port {
  role: PortRole | null;
}

export interface PortGlobeProps {
  ports: Port[];
  origin: string;
  destination: string;
  /** Fired when a marker is clicked on the globe, naming which field it should fill. */
  onSelectPort: (portName: string, role: PortRole) => void;
  /** Real route option currently shown in the form (if any) -- its `path` drives the drawn route shape. */
  selectedRoute?: RouteOption | null;
  className?: string;
}

const DEFAULT_ALTITUDE = 1.8;
const FLY_TO_ALTITUDE = 1.4;
const FLY_TO_MS = 1200;
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

export default function PortGlobe({
  ports,
  origin,
  destination,
  onSelectPort,
  selectedRoute,
  className,
}: PortGlobeProps) {
  const globeRef = useRef<GlobeMethods | undefined>(undefined);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [dims, setDims] = useState({ width: 0, height: 480 });
  const [globeReady, setGlobeReady] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia(REDUCED_MOTION).matches);
  // Idle rotation: off with reduced motion, and once a port is chosen.
  const [rotating, setRotating] = useState(() => !reducedMotion && !origin && !destination);
  const [seenPair, setSeenPair] = useState(`${origin}|${destination}`);
  if (seenPair !== `${origin}|${destination}`) {
    setSeenPair(`${origin}|${destination}`);
    if (origin || destination) setRotating(false);
  }

  useEffect(() => {
    const query = window.matchMedia(REDUCED_MOTION);
    const onChange = () => {
      setReducedMotion(query.matches);
      if (query.matches) setRotating(false);
    };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  // Responsive sizing: react-globe.gl wants explicit width/height, not %.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      // Width is 0 while the map tab is hidden; keep the last size.
      if (!entry || entry.contentRect.width === 0) return;
      const width = entry.contentRect.width;
      setDims({ width, height: Math.max(300, Math.min(Math.round(width), 480)) });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!globeReady || !globeRef.current) return;
    const controls = globeRef.current.controls();
    controls.autoRotate = rotating;
    controls.autoRotateSpeed = 0.6;
  }, [globeReady, rotating]);

  // A drag or zoom also stops the rotation.
  useEffect(() => {
    if (!globeReady || !globeRef.current) return;
    const controls = globeRef.current.controls();
    const stopRotation = () => setRotating(false);
    controls.addEventListener('start', stopRotation);
    return () => controls.removeEventListener('start', stopRotation);
  }, [globeReady]);

  const portsByName = useMemo(() => {
    const map = new Map<string, Port>();
    for (const p of ports) map.set(p.name, p);
    return map;
  }, [ports]);

  const pointsData: GlobePort[] = useMemo(
    () =>
      ports.map((p) => ({
        ...p,
        role: p.name === origin ? 'origin' : p.name === destination ? 'destination' : null,
      })),
    [ports, origin, destination]
  );

  // Names the chosen ports, so origin and destination do not rely on colour.
  const labelsData = useMemo(() => pointsData.filter((p) => p.role), [pointsData]);

  // Fly the camera to a port when it becomes selected via the DROPDOWN (not
  // a globe click -- clicking a marker already puts that point front and
  // center under the cursor, so a second forced fly-to there would fight
  // the user's own camera move). Tracked via a ref pair so this effect can
  // tell "dropdown changed" apart from "globe click changed the same state".
  const lastFlownRef = useRef<{ origin: string; destination: string }>({ origin: '', destination: '' });
  const lastClickedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!globeReady || !globeRef.current) return;
    const changedField: PortRole | null =
      origin !== lastFlownRef.current.origin
        ? 'origin'
        : destination !== lastFlownRef.current.destination
          ? 'destination'
          : null;
    lastFlownRef.current = { origin, destination };
    if (!changedField) return;

    const newValue = changedField === 'origin' ? origin : destination;
    if (!newValue || newValue === lastClickedRef.current) {
      // Either cleared, or this exact selection just came from a globe
      // click (already centered) -- skip the redundant fly-to.
      lastClickedRef.current = null;
      return;
    }
    const port = portsByName.get(newValue);
    if (!port) return;
    globeRef.current.pointOfView({ lat: port.lat, lng: port.lon, altitude: FLY_TO_ALTITUDE }, reducedMotion ? 0 : FLY_TO_MS);
  }, [origin, destination, portsByName, globeReady, reducedMotion]);

  const handlePointClick = (point: object) => {
    const port = point as GlobePort;
    setRotating(false);
    lastClickedRef.current = port.name;
    // Cleanest single-callback API: caller decides which field to fill.
    // Default heuristic -- empty origin fills first, otherwise destination,
    // otherwise re-picking replaces whichever field this port already was,
    // otherwise overwrite destination (least surprising "start over" case).
    let role: PortRole;
    if (port.name === origin) role = 'origin';
    else if (port.name === destination) role = 'destination';
    else if (!origin) role = 'origin';
    else if (!destination) role = 'destination';
    else role = 'destination';
    onSelectPort(port.name, role);
  };

  // Real route path (Suez/Cape-shaped polyline) when the backend returned
  // one for the currently selected route option. Falls back to a straight
  // arc (arcsData) only when both ports are chosen but no real path is
  // available yet (e.g. route still loading) so the connection is still
  // visible immediately.
  const hasRealPath = !!selectedRoute?.path && selectedRoute.path.length >= 2;

  const pathsData = useMemo(() => {
    if (!hasRealPath) return [];
    return [{ path: selectedRoute!.path as [number, number][] }];
  }, [hasRealPath, selectedRoute]);

  const arcsData = useMemo(() => {
    if (hasRealPath) return [];
    const o = origin ? portsByName.get(origin) : undefined;
    const d = destination ? portsByName.get(destination) : undefined;
    if (!o || !d) return [];
    return [{ startLat: o.lat, startLng: o.lon, endLat: d.lat, endLng: d.lon }];
  }, [hasRealPath, origin, destination, portsByName]);

  return (
    <div ref={containerRef} className={`flex flex-col items-center gap-4 ${className ?? ''}`}>
      {dims.width > 0 && (
        <div className="cursor-grab [&_canvas]:contrast-[1.05] [&_canvas]:grayscale">
          <Globe
            ref={globeRef}
            width={dims.width}
            height={dims.height}
            globeImageUrl={GLOBE_TEXTURE_URL}
            bumpImageUrl={GLOBE_BUMP_URL}
            backgroundColor="rgba(0,0,0,0)"
            showAtmosphere={false}
            onGlobeReady={() => {
              setGlobeReady(true);
              globeRef.current?.pointOfView({ lat: 20, lng: 40, altitude: DEFAULT_ALTITUDE }, 0);
            }}
            // Points (ports)
            pointsData={pointsData}
            pointLat="lat"
            pointLng="lon"
            pointAltitude={0.01}
            // Slightly larger than three-globe's own default (0.25) -- these
            // are real click targets (port selection), not decorative dots,
            // so they need a comfortably clickable radius, not just a visible
            // one.
            pointRadius={(d: object) => ((d as GlobePort).role ? 0.65 : 0.42)}
            pointColor={(d: object) => ((d as GlobePort).role ? MARK : UNSELECTED_POINT)}
            pointLabel={(d: object) => {
              const p = d as GlobePort;
              const roleTag = p.role ? ` (${p.role})` : '';
              return `${p.name}, ${p.country}${roleTag}`;
            }}
            pointsMerge={false}
            onPointClick={handlePointClick}
            // Real route polyline when available
            pathsData={pathsData}
            pathPoints="path"
            pathPointLat={(p: unknown) => (p as [number, number])[0]}
            pathPointLng={(p: unknown) => (p as [number, number])[1]}
            pathColor={() => MARK}
            pathStroke={1.5}
            pathTransitionDuration={reducedMotion ? 0 : 800}
            // Straight-arc fallback (no real path yet)
            arcsData={arcsData}
            arcColor={() => MARK}
            arcStroke={1}
            arcAltitudeAutoScale={0.3}
            arcDashLength={0.6}
            arcDashGap={0.3}
            arcsTransitionDuration={reducedMotion ? 0 : 1000}
            pointsTransitionDuration={reducedMotion ? 0 : 1000}
            labelsData={labelsData}
            labelLat={(d: object) => (d as GlobePort).lat + 2.5}
            labelLng="lon"
            labelText={(d: object) => `${(d as GlobePort).role === 'origin' ? 'From' : 'To'} ${(d as GlobePort).name}`}
            labelSize={2}
            labelAltitude={0.02}
            labelIncludeDot={false}
            labelColor={() => MARK}
          />
        </div>
      )}
      {globeReady && (
        <button
          type="button"
          onClick={() => setRotating(!rotating)}
          className={buttonClass('secondary', 'sm')}
        >
          {rotating ? 'Pause rotation' : 'Rotate globe'}
        </button>
      )}
    </div>
  );
}
