import {
  ArrowRight,
  BarChart3,
  Cloud,
  Compass,
  Gauge,
  Leaf,
  Route as RouteIcon,
} from 'lucide-react';
import type { ComponentType } from 'react';
import { Link } from 'react-router-dom';
import { useScrollReveal } from '../lib/useScrollReveal';

/**
 * Home hero / feature imagery -- real, free-license maritime photography
 * from Unsplash (Unsplash License: free for commercial + non-commercial
 * use, no attribution required), hotlinked via Unsplash's own image CDN.
 * Every URL below was verified (HTTP 200, image/jpeg, and true pixel
 * dimensions via the `fm=json` metadata endpoint -- WebFetch's own
 * "landscape orientation" description turned out unreliable for at least
 * one candidate, so dimensions were re-checked directly rather than
 * trusted) before use -- see task report for the verification pass. Query
 * params request a web-appropriate size/format rather than multi-MB
 * originals.
 */
const IMAGES = {
  // Container ship loading under gantry cranes at dusk, Hong Kong. 6016x3200
  // (1.88:1) -- genuinely wide, crops cleanly into a full-bleed hero.
  hero: 'https://images.unsplash.com/photo-1590496793907-4d66e2994b4d?fm=jpg&q=80&w=2000&auto=format&fit=crop',
  // Cargo carrier at Hai Phong International Container Terminal, Vietnam.
  // Source is portrait (4000x6000) despite reading as landscape in listing
  // text -- used at a contained card size (not full-bleed) where the crop
  // reads fine.
  shipAtDock:
    'https://images.unsplash.com/photo-1670121180530-cfcba4438038?fm=jpg&q=80&w=1400&auto=format&fit=crop',
  // Aerial view of stacked shipping containers, Singapore. 3936x2624 (1.5:1).
  containerYard:
    'https://images.unsplash.com/photo-1494412685616-a5d310fbb07d?fm=jpg&q=80&w=1400&auto=format&fit=crop',
  // Sunset over open ocean from a vessel deck. 7950x5963 (1.33:1).
  oceanHorizon:
    'https://images.unsplash.com/photo-1678573140163-94492945a57a?fm=jpg&q=80&w=1400&auto=format&fit=crop',
};

const STATS: [string, string][] = [
  ['6', 'objectives scored per candidate'],
  ['5', 'coordinated microservices'],
  ['2', 'algorithms — QPSO + NSGA-II'],
  ['0', 'straight-line route approximations'],
];

const CAPABILITIES: {
  icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean }>;
  title: string;
  body: string;
  featured?: boolean;
  image?: string;
  imageAlt?: string;
}[] = [
  {
    icon: Compass,
    title: 'Search the configuration space',
    body: 'A quantum-inspired optimizer (QPSO) generates candidate fleet configurations — vessel, route, speed, fuel — and scores each one by calling back into the prediction and emissions models, sweeping thousands of combinations no manual comparison could cover.',
    featured: true,
  },
  {
    icon: Gauge,
    title: 'Predict fuel, cost & time',
    body: 'An ensemble XGBoost model estimates fuel consumption, operating cost, and voyage time for any vessel, route, speed and fuel combination before a single decision is made.',
  },
  {
    icon: Leaf,
    title: 'Convert to lifecycle emissions',
    body: 'Predicted fuel is passed through a lifecycle GHG calculator built on real IMO and EU-MRV emission factors, giving each candidate a defensible carbon figure.',
  },
  {
    icon: BarChart3,
    title: 'Rank with a Pareto front',
    body: 'NSGA-II ranks the scored population into a non-dominated Pareto front, so trade-offs between fuel, cost, emissions and reliability stay visible instead of collapsing to one number.',
  },
  {
    icon: RouteIcon,
    title: 'Real-world routing',
    body: 'Distances and waypoints come from actual maritime routing (searoute), not straight-line approximations — Suez, Cape and other real corridor options are represented.',
    image: IMAGES.containerYard,
    imageAlt: 'Aerial view of colorful shipping containers stacked in a busy industrial port',
  },
  {
    icon: Cloud,
    title: 'Live weather along the route',
    body: 'Wind, wave and current conditions are sampled from Open-Meteo along the real route path, feeding directly into the fuel and voyage-time predictions.',
  },
];

const PROCESS_STEPS: { image: string; alt: string; eyebrow: string; title: string; body: string }[] = [
  {
    image: IMAGES.shipAtDock,
    alt: 'A cargo carrier docked at an international container terminal',
    eyebrow: 'Step 1 — Predict',
    title: 'Model the physics of the voyage before it happens',
    body: 'Feed in a vessel, a route and a target speed. The prediction engine — an ensemble XGBoost model trained on real operating data — returns fuel burn, cost and transit time for that exact combination, not a rule-of-thumb estimate.',
  },
  {
    image: IMAGES.containerYard,
    alt: 'Aerial view of colorful shipping containers stacked in a busy industrial port',
    eyebrow: 'Step 2 — Search',
    title: 'Explore thousands of configurations, not one guess',
    body: 'A quantum-inspired particle swarm optimizer (QPSO) sweeps the full configuration space — vessel, route, speed, fuel type — scoring every candidate against fuel, cost, emissions and reliability simultaneously.',
  },
  {
    image: IMAGES.oceanHorizon,
    alt: 'Sunset over the open ocean viewed from a vessel deck',
    eyebrow: 'Step 3 — Decide',
    title: 'See the trade-offs, not a single black-box answer',
    body: 'NSGA-II ranks every candidate into a non-dominated Pareto front. You see exactly what a faster voyage costs in fuel, and what a greener one costs in time — a real decision, not a recommendation to trust blindly.',
  },
];

function Reveal({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const ref = useScrollReveal<HTMLDivElement>();
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

export default function Home() {
  return (
    <div>
      {/* Hero -- full-bleed background photo with a decisive left-anchored
          scrim so the photo stays visible (especially its right two-thirds)
          while the headline sits on genuinely dark, high-contrast navy, not
          a faint wash. Theme-invariant brand-navy token is used for the
          scrim (not primary, which inverts to near-white in dark mode --
          see index.css). The photo+scrim layer spans the ENTIRE section,
          including the stat bar beneath the headline -- previously the
          stat bar sat in its own sibling div with a flat bg-brand-navy,
          which read as a hard, separate block stacked under the photo
          rather than one continuous hero. Extending the image/scrim layer
          down (via inset-0 on the section's full height, stat bar included)
          and giving the stat bar itself a transparent background merges
          them into a single visual field. */}
      <section className="relative overflow-hidden border-b border-border bg-brand-navy">
        <div className="absolute inset-0">
          <img
            src={IMAGES.hero}
            alt="A container ship being loaded by gantry cranes at a busy industrial port at dusk"
            className="h-full w-full object-cover object-[65%_center]"
            loading="eager"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-brand-navy via-brand-navy/85 to-brand-navy/20" />
          <div className="absolute inset-0 bg-gradient-to-t from-brand-navy/70 via-transparent to-brand-navy/10" />
          {/* Extra darkening specifically toward the bottom, where the stat
              bar now sits directly on the photo/scrim instead of a solid
              band -- keeps the stat numbers at full white-on-dark contrast
              without needing a hard background behind them. */}
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-brand-navy/95" />
        </div>

        <div className="relative mx-auto max-w-[1400px] px-4 py-24 sm:px-6 sm:py-32 lg:py-40">
          <div className="max-w-2xl">
            <p className="mb-5 inline-flex items-center rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-white backdrop-blur-sm">
              Maritime Fleet Decision Support
            </p>
            <h1 className="text-5xl font-extrabold leading-[1.05] tracking-tight text-white sm:text-6xl lg:text-[68px]">
              Optimize every voyage before you commit to it.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/90">
              Q-Fleet AI predicts fuel consumption, operating cost and lifecycle emissions for
              any vessel-route-speed-fuel combination, then searches the full configuration
              space with a multi-objective optimizer to surface the trade-offs that matter for
              a deployment decision.
            </p>
            <div className="mt-10 flex flex-col gap-3 sm:flex-row">
              <Link
                to="/voyage-setup"
                className="flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-7 py-3.5 text-base font-semibold text-white shadow-lg shadow-black/30 transition-all duration-200 hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-brand-navy"
              >
                Start a Voyage Optimization
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link
                to="/about"
                className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-white/70 px-7 py-3.5 text-base font-semibold text-white transition-all duration-200 hover:bg-white hover:text-brand-navy focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-brand-navy"
              >
                How it works
              </Link>
            </div>

            {/* Small accent-colored detail chip, floated on the photo itself
                -- a real, specific data point rather than a generic caption. */}
            <div className="mt-10 inline-flex items-center gap-4 rounded-xl border border-white/15 bg-black/25 px-5 py-3 backdrop-blur-sm">
              <p className="font-data select-none text-2xl font-bold text-white">24/7</p>
              <p className="text-xs font-medium uppercase leading-snug tracking-wide text-white/70">
                Live fleet
                <br />
                visibility
              </p>
            </div>
          </div>
        </div>

        {/* Stat bar -- credibility signal directly under the hero. Now sits
            directly on the photo/scrim layer above (transparent background,
            not a solid navy block) so it reads as part of one continuous
            hero image rather than a separate band stacked underneath it --
            the bottom-anchored darkening gradient on the image layer keeps
            these numbers at full contrast. select-none + tabular-nums
            font-data class guarantees no caret/cursor artifact can render
            inside these values regardless of browser/devtools state. */}
        <div className="relative border-t border-white/10">
          <dl className="mx-auto grid max-w-[1400px] grid-cols-2 gap-6 px-4 py-8 sm:px-6 lg:grid-cols-4 lg:gap-8">
            {STATS.map(([stat, label]) => (
              <div key={label}>
                <dt className="select-none font-data text-3xl font-bold text-white sm:text-4xl">
                  {stat}
                </dt>
                <dd className="mt-1 text-xs font-medium uppercase tracking-wide text-white/70 sm:text-sm">
                  {label}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Capability grid -- one card visually promoted to a "featured"
          callout (spans 2 columns, filled accent background, white text)
          rather than six uniform tiles. This is the page's first genuinely
          distinctive layout choice: asymmetric grid + real color blocking,
          not a repeated card pattern. */}
      <section className="mx-auto max-w-[1400px] px-4 py-20 sm:px-6 sm:py-28 lg:py-32">
        <Reveal className="mb-14 max-w-3xl">
          <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-accent">Capabilities</h2>
          <p className="mt-4 text-4xl font-black leading-[1.05] tracking-tight text-foreground sm:text-5xl lg:text-6xl">
            From raw voyage inputs to a ranked set of trade-offs.
          </p>
          <p className="mt-6 max-w-xl text-lg font-normal leading-relaxed text-muted-foreground">
            Every optimization run moves through the same pipeline: predict, price the
            emissions, search the configuration space, and rank what comes back — so an
            operator sees the full trade-off, not a single black-box recommendation.
          </p>
        </Reveal>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map(({ icon: Icon, title, body, featured, image, imageAlt }) => (
            <Reveal key={title} className={featured ? 'sm:col-span-2' : ''}>
              {featured ? (
                <div className="flex h-full flex-col justify-center gap-4 overflow-hidden rounded-2xl bg-brand-navy p-8 shadow-lg sm:p-10">
                  <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-white/15 text-white">
                    <Icon size={22} aria-hidden />
                  </span>
                  <h3 className="text-2xl font-extrabold tracking-tight text-white sm:text-[26px]">
                    {title}
                  </h3>
                  <p className="max-w-xl text-base leading-relaxed text-white/80">{body}</p>
                </div>
              ) : image ? (
                <div className="group h-full overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg">
                  <div className="h-40 overflow-hidden">
                    <img
                      src={image}
                      alt={imageAlt ?? ''}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="p-6">
                    <h3 className="text-xl font-extrabold tracking-tight text-foreground">{title}</h3>
                    <p className="mt-2 text-sm font-normal leading-relaxed text-muted-foreground">
                      {body}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="h-full rounded-xl border border-border bg-card p-6 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg">
                  <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-accent/10 text-accent">
                    <Icon size={22} aria-hidden />
                  </span>
                  <h3 className="text-xl font-extrabold tracking-tight text-foreground">{title}</h3>
                  <p className="mt-2 text-sm font-normal leading-relaxed text-muted-foreground">
                    {body}
                  </p>
                </div>
              )}
            </Reveal>
          ))}
        </div>
      </section>

      {/* Pull-quote / metric callout -- oversized standalone typographic
          break between the capability grid and the process section, on a
          light-muted band so it reads as its own designed moment rather
          than a continuation of the white page above and below it. */}
      <section className="border-y border-border bg-muted/60 py-20 sm:py-28">
        <Reveal className="mx-auto max-w-4xl px-4 text-center sm:px-6">
          <p className="font-data select-none text-6xl font-extrabold tracking-tight text-accent sm:text-7xl lg:text-8xl">
            6 objectives.
          </p>
          <p className="mx-auto mt-4 max-w-2xl text-xl font-medium leading-snug text-foreground sm:text-2xl">
            Every candidate configuration is scored on fuel, cost, time, emissions and
            reliability at once — not reduced to a single number that hides what you gave up.
          </p>
        </Reveal>
      </section>

      {/* Process -- alternating image/text split sections, each in its own
          contained "row card" rather than loose floating blocks: a soft
          card background, padding, and border give each step a visible
          boundary, and generous 3xl-scale gaps between rows (not just
          within them) create real breathing room instead of a cramped
          stack. Images keep the rounded + shadow framing treatment. */}
      <section className="bg-background py-20 sm:py-28 lg:py-32">
        <div className="mx-auto max-w-[1400px] px-4 sm:px-6">
          <Reveal className="mb-16 max-w-2xl">
            <h2 className="text-sm font-bold uppercase tracking-widest text-accent">How it works</h2>
            <p className="mt-3 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
              Three stages, one coherent decision.
            </p>
          </Reveal>

          <div className="flex flex-col gap-10 sm:gap-14">
            {PROCESS_STEPS.map((step, i) => (
              <Reveal key={step.title}>
                <div
                  className={`flex flex-col gap-8 rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8 lg:items-center lg:gap-14 lg:p-10 ${
                    i % 2 === 1 ? 'lg:flex-row-reverse' : 'lg:flex-row'
                  }`}
                >
                  <div className="lg:w-1/2">
                    <div className="overflow-hidden rounded-xl border border-border shadow-lg">
                      <img
                        src={step.image}
                        alt={step.alt}
                        className="h-64 w-full object-cover sm:h-80 lg:h-96"
                        loading="lazy"
                      />
                    </div>
                  </div>
                  <div className="lg:w-1/2">
                    <p className="text-xs font-bold uppercase tracking-widest text-accent">
                      {step.eyebrow}
                    </p>
                    <h3 className="mt-3 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                      {step.title}
                    </h3>
                    <p className="mt-4 text-base leading-relaxed text-muted-foreground">
                      {step.body}
                    </p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* CTA band */}
      <section className="border-t border-border bg-brand-navy">
        <Reveal className="mx-auto flex max-w-[1400px] flex-col items-start gap-6 px-4 py-16 sm:px-6 sm:py-20 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              Ready to compare fleet configurations?
            </h2>
            <p className="mt-3 max-w-lg text-base text-white/80">
              Set your vessel, route and constraints once — Q-Fleet AI returns a Pareto front of
              non-dominated trade-offs in seconds.
            </p>
          </div>
          <Link
            to="/voyage-setup"
            className="flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-white px-7 py-3.5 text-base font-semibold text-brand-navy shadow-lg shadow-black/10 transition-all duration-200 hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-brand-navy"
          >
            Go to Voyage Setup
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </Reveal>
      </section>
    </div>
  );
}
