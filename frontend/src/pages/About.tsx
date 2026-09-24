import { ArrowRight, Cloud, Database, GitBranch, Route as RouteIcon, ShieldCheck, Waypoints } from 'lucide-react';
import { Link } from 'react-router-dom';

/**
 * About page imagery -- same sourcing standard as Home: real, free-license
 * Unsplash photography (Unsplash License, no attribution required), each
 * one visually inspected before use (a couple of candidate IDs from the
 * same era of this search turned out to be a leisure yacht and a warehouse
 * forklift once actually opened, despite plausible-sounding filenames --
 * confirmed off-topic and dropped). `cranesDaylight` is a newly verified
 * aerial container-terminal shot; the rest reuse Home's already-verified
 * photos so the two pages share a consistent visual world instead of
 * introducing more unverified imagery.
 */
const IMAGES = {
  // Aerial daytime view of a large container terminal with gantry cranes.
  // 3991x2661 (1.5:1) -- verified by direct visual inspection.
  cranesDaylight:
    'https://images.unsplash.com/photo-1494412574643-ff11b0a5c1c3?fm=jpg&q=80&w=1600&auto=format&fit=crop',
  // Container ship loading under gantry cranes at dusk (same photo as
  // Home's hero) -- reused deliberately for visual continuity between pages.
  heroShip:
    'https://images.unsplash.com/photo-1590496793907-4d66e2994b4d?fm=jpg&q=80&w=2000&auto=format&fit=crop',
  // Cargo carrier at an international container terminal (same as Home).
  shipAtDock:
    'https://images.unsplash.com/photo-1670121180530-cfcba4438038?fm=jpg&q=80&w=1400&auto=format&fit=crop',
  // Sunset over open ocean from a vessel deck (same as Home).
  oceanHorizon:
    'https://images.unsplash.com/photo-1678573140163-94492945a57a?fm=jpg&q=80&w=1400&auto=format&fit=crop',
};

const SERVICES = [
  {
    name: 'data-service',
    role: 'Ingests, cleans, validates and feature-engineers vessel, route, weather, AIS and fuel data, and exposes a query API for the rest of the pipeline.',
  },
  {
    name: 'prediction-service',
    role: 'An ensemble XGBoost model that turns processed features into fuel consumption, operating cost and voyage-time predictions.',
  },
  {
    name: 'emissions-service',
    role: 'A lifecycle GHG calculator built on real IMO and EU-MRV emission factors, converting predicted fuel and fuel type into emissions.',
  },
  {
    name: 'optimization-service',
    role: 'Generates candidate fleet configurations with a quantum-inspired optimizer (QPSO), scores each by round-tripping through prediction and emissions, then ranks the population with NSGA-II into a Pareto front.',
  },
  {
    name: 'gateway',
    role: 'Aggregates all four services behind a single API surface that the dashboard talks to.',
  },
];

const TECH = [
  {
    icon: GitBranch,
    title: 'XGBoost fuel prediction',
    body: 'Fuel consumption is driven by nonlinear interactions — speed-cubed drag, cargo load crossed with weather severity, vessel-type efficiency curves — that gradient-boosted trees capture natively, alongside the mixed numeric and categorical feature set the pipeline produces.',
  },
  {
    icon: ShieldCheck,
    title: 'Real IMO / EU-MRV emission factors',
    body: 'Lifecycle GHG figures are computed from the same emission-factor references used in regulatory reporting, not an approximated or made-up conversion.',
  },
  {
    icon: Waypoints,
    title: 'QPSO + NSGA-II optimization',
    body: 'Quantum-inspired particle swarm optimization explores the vessel/route/speed/fuel search space; NSGA-II performs non-dominated sorting on the scored population so the result is a genuine Pareto front, not a single "best" answer that hides trade-offs.',
  },
  {
    icon: RouteIcon,
    title: 'Real maritime routing',
    body: 'Route distances and waypoints come from searoute, reflecting actual sea corridors (Suez, Cape of Good Hope, and other real alternatives) instead of great-circle straight lines.',
    image: IMAGES.shipAtDock,
    imageAlt: 'A cargo carrier docked at an international container terminal',
  },
  {
    icon: Cloud,
    title: 'Live weather via Open-Meteo',
    body: 'Wind, wave and current data are sampled from Open-Meteo along the real computed route path and factored into fuel and voyage-time predictions.',
    image: IMAGES.cranesDaylight,
    imageAlt: 'Aerial daytime view of a container terminal with gantry cranes and stacked containers',
  },
  {
    icon: Database,
    title: 'Calibrated data foundation',
    body: 'Vessel specifications anchor on a real, public fleet dataset; a physics-plausible generator fills in what no free dataset provides jointly, with the full methodology documented in the data-service README.',
    image: IMAGES.oceanHorizon,
    imageAlt: 'Sunset over the open ocean viewed from a vessel deck',
  },
];

export default function About() {
  return (
    <div>
      {/* Hero -- same full-bleed photo + decisive navy scrim treatment as
          Home, for visual consistency across the two pages. */}
      <section className="relative overflow-hidden border-b border-border bg-brand-navy">
        <div className="absolute inset-0">
          <img
            src={IMAGES.cranesDaylight}
            alt="Aerial daytime view of a container terminal with gantry cranes and stacked containers"
            className="h-full w-full object-cover"
            loading="eager"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-brand-navy via-brand-navy/85 to-brand-navy/25" />
          <div className="absolute inset-0 bg-gradient-to-t from-brand-navy/75 via-transparent to-brand-navy/15" />
        </div>

        <div className="relative mx-auto max-w-[1400px] px-4 py-20 sm:px-6 sm:py-28">
          <div className="max-w-2xl">
            <p className="mb-5 inline-flex items-center rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-white backdrop-blur-sm">
              About Q-Fleet AI
            </p>
            <h1 className="text-4xl font-black leading-[1.05] tracking-tight text-white sm:text-5xl lg:text-6xl">
              A decision-support platform for maritime fleet operators.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/90">
              Q-Fleet AI predicts a vessel&rsquo;s fuel consumption, operating cost and voyage
              time with an ensemble machine-learning model, converts that into lifecycle
              greenhouse-gas emissions, then searches the space of fleet configurations —
              vessel, route, speed, fuel — with a quantum-inspired optimizer whose candidates
              are scored by calling back into the prediction and emissions logic.
            </p>
          </div>
        </div>
      </section>

      {/* Architecture */}
      <section className="mx-auto max-w-[1400px] px-4 py-20 sm:px-6 sm:py-28">
        <div className="grid grid-cols-1 gap-14 lg:grid-cols-[1fr_420px] lg:items-start">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-accent">Architecture</h2>
            <p className="mt-4 text-4xl font-black leading-[1.05] tracking-tight text-foreground sm:text-5xl">
              Five microservices, one data contract.
            </p>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground">
              Each service communicates over RabbitMQ — RPC request/reply for calls needing a
              synchronous answer, plain queues for fire-and-forget jobs — and every hand-off
              point in the pipeline is a versioned schema shared by every service rather than
              redefined per-service. The optimization loop is not a one-way pipeline: every
              candidate the optimizer proposes round-trips through prediction and emissions
              before the ranking step can run.
            </p>

            <ol className="mt-10 flex flex-col gap-4">
              {SERVICES.map((svc, idx) => (
                <li
                  key={svc.name}
                  className="flex gap-4 rounded-xl border border-border bg-card p-5 shadow-sm"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/10 font-data text-sm font-bold text-accent">
                    {idx + 1}
                  </span>
                  <div>
                    <p className="font-data text-base font-bold text-foreground">{svc.name}</p>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{svc.role}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="overflow-hidden rounded-2xl border border-border shadow-xl">
            <img
              src={IMAGES.heroShip}
              alt="A container ship being loaded by gantry cranes at a busy industrial port at dusk"
              className="h-72 w-full object-cover lg:h-full lg:max-h-[640px]"
              loading="lazy"
            />
          </div>
        </div>
      </section>

      {/* Technology */}
      <section className="border-t border-border bg-card">
        <div className="mx-auto max-w-[1400px] px-4 py-20 sm:px-6 sm:py-28">
          <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-accent">The technology</h2>
          <p className="mt-4 max-w-2xl text-4xl font-black leading-[1.05] tracking-tight text-foreground sm:text-5xl">
            Built on real models and real data, not approximations.
          </p>

          <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {TECH.map(({ icon: Icon, title, body, image, imageAlt }) => (
              <div
                key={title}
                className="h-full overflow-hidden rounded-xl border border-border bg-background shadow-sm"
              >
                {image ? (
                  <div className="h-36 overflow-hidden">
                    <img src={image} alt={imageAlt ?? ''} loading="lazy" className="h-full w-full object-cover" />
                  </div>
                ) : null}
                <div className="p-6">
                  <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-muted text-accent">
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  <h3 className="text-xl font-extrabold tracking-tight text-foreground">{title}</h3>
                  <p className="mt-2 text-sm font-normal leading-relaxed text-muted-foreground">{body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA -- same solid navy band treatment as Home's closing CTA. */}
      <section className="border-t border-border bg-brand-navy">
        <div className="mx-auto flex max-w-[1400px] flex-col items-start gap-6 px-4 py-16 sm:px-6 sm:py-20 md:flex-row md:items-center md:justify-between">
          <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            See it evaluate a real voyage.
          </h2>
          <Link
            to="/voyage-setup"
            className="flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-white px-7 py-3.5 text-base font-semibold text-brand-navy shadow-lg shadow-black/10 transition-all duration-200 hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-brand-navy"
          >
            Go to Voyage Setup
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}
