import type { ReactNode } from 'react';
import PageHeader from '../components/ui/PageHeader';
import Panel from '../components/ui/Panel';

const SOURCES: [string, ReactNode][] = [
  [
    'Fuel, cost and time models',
    'Three XGBoost models estimate fuel, cost and time. They learned from 30,000 made-up voyages, each labelled by a simplified physics formula. No data from real voyages is involved.',
  ],
  [
    'Cost',
    'Fuel times an assumed price, plus an assumed 800 USD per hour at sea. Prices in USD per tonne: HFO 500, diesel 650, LNG 700, methanol 800, ammonia 900, hydrogen 1,400. These are not market quotes. Port and canal fees are left out.',
  ],
  [
    'Emissions',
    'Fuel burned times a factor per fuel, in tonnes of CO2 equivalent. Combustion CO2 factors for HFO, diesel and LNG follow the EU MRV and IMO values. Upstream emissions and methane slip are assumed mid-range values.',
  ],
  [
    'Routes',
    'Sea-lane distances from the searoute library, which uses a shipping-lane network dating from about 2000. Where avoiding Suez changes the distance by 5% or more, you can choose between two routes.',
  ],
  [
    'Weather',
    'With both ports set, the Plan page and the optimizer use current wind and wave readings from Open-Meteo, averaged over the route points that answer. Ocean current is a fixed placeholder of 0.5 knots. Without both ports, or if no point answers, assumed values stand in.',
  ],
  [
    'Reliability and cargo scores',
    'Reliability, cargo satisfaction and fleet utilization are simple formulas written for this project. Use them to compare options, not as measured probabilities.',
  ],
];

const LIMITS = [
  'The models approximate a formula, so their accuracy says nothing about how a real ship behaves.',
  'The fleet is ten example vessels, two of each type. They are not real ships.',
  'Any fuel can be paired with any vessel. Engine compatibility, bunkering availability and shore power are not modeled.',
  'Weather is today’s reading, not a forecast for when the ship reaches each point. Temperature does not change the estimate.',
  'Ammonia and hydrogen are assumed to be made from fossil gas. Nitrous oxide from burning ammonia is left out, so its emissions are likely too low.',
  'A delivery date assumes departure now. Late options score lower on reliability but can still appear.',
  'The search samples a limited number of options. A better one may exist outside the sample.',
];

export default function About() {
  return (
    <div className="flex max-w-3xl flex-col gap-4 p-4 sm:p-6">
      <PageHeader title="Method" description="How a run works, where the numbers come from, and what they leave out." />

      <Panel title="A run">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-foreground">
          <li>
            A search method called QPSO (quantum-inspired, running on ordinary computers) proposes combinations of
            vessel, route, speed (8 to 24 knots) and fuel. Vessels too small for the cargo are excluded.
          </li>
          <li>Each combination gets a fuel, cost and time estimate, then an emissions figure.</li>
          <li>
            NSGA-II compares them on six goals: fuel, cost, emissions, reliability, cargo satisfaction and fleet
            utilization. It drops an option when another is at least as good on all six and better on one or more.
          </li>
          <li>
            The results page recommends the option closest to the best value on each goal, preferring those that meet
            your delivery date.
          </li>
        </ol>
      </Panel>

      <Panel title="Where the numbers come from">
        <dl className="space-y-3 text-sm">
          {SOURCES.map(([term, detail]) => (
            <div key={term}>
              <dt className="font-semibold text-foreground">{term}</dt>
              <dd className="mt-0.5 text-muted-foreground">{detail}</dd>
            </div>
          ))}
        </dl>
      </Panel>

      <Panel title="Limits">
        <ul className="list-disc space-y-1 pl-5 text-sm text-foreground">
          {LIMITS.map((limit) => (
            <li key={limit}>{limit}</li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
