import { Check, TriangleAlert } from 'lucide-react';
import { OBJECTIVE_META, type ObjectiveKey, type OptimizationCandidate, type OptimizationRequest } from '../../types';
import { explain, isLow, TITLE_LABELS, type Decision, type Title } from '../../lib/reasoning';
import ShapeMark, { type Shape } from '../ui/ShapeMark';
import Ticket from '../ui/Ticket';
import { TITLE_SHAPES } from './shapes';
import {
  arrivalFor,
  dateText,
  durationText,
  formatObjective,
  fuelText,
  number,
  routeName,
  speedText,
  unitOf,
  vesselName,
  voyageHours,
  withUnit,
} from './format';

interface OptionCardsProps {
  candidates: OptimizationCandidate[];
  decision: Decision;
  request: OptimizationRequest;
  createdAt: string;
  selected: number;
  onSelect: (index: number) => void;
}

function goalLabel(key: ObjectiveKey): string {
  return `${OBJECTIVE_META[key].label}${OBJECTIVE_META[key].unit === '0-1 index' ? ' (0-1)' : ''}`;
}

/** Every goal that differs, so no card hides what another is judged on. */
function cardGoals(candidates: OptimizationCandidate[], decision: Decision): ObjectiveKey[] {
  const goals: ObjectiveKey[] = decision.varying.length
    ? [...decision.varying]
    : ['operating_cost', 'lifecycle_ghg', 'reliability'];
  // A weak score is shown even when every option shares it.
  if (!goals.includes('reliability') && isLow('reliability', candidates[decision.recommended].objectives.reliability)) {
    goals.push('reliability');
  }
  return goals;
}

const DEADLINE_NOTES: Partial<Record<Decision['deadline'], string>> = {
  missed: 'No option meets the delivery deadline. The options below all arrive late.',
  unknown: 'This run has no voyage times, so the delivery deadline could not be checked.',
};

/** The goal each single-goal winner is shown by. */
const HEADLINE: Record<Exclude<Title, 'recommended'>, ObjectiveKey> = {
  cheapest: 'operating_cost',
  greenest: 'lifecycle_ghg',
  reliable: 'reliability',
};

/** Where each large mark sits in the corner of its tile. */
const CORNER: Record<Shape, string> = {
  square: 'right-6 top-6',
  circle: 'right-6 top-6',
  quarter: 'right-0 top-0',
  half: 'right-6 top-5',
};

const COLUMNS = ['', 'md:grid-cols-1', 'md:grid-cols-2', 'md:grid-cols-3'];

function money(value: number): string {
  return `$${formatObjective('operating_cost', value)}`;
}

function headline(key: ObjectiveKey, value: number): string {
  return key === 'operating_cost' ? money(value) : withUnit(key, value);
}

export default function OptionCards({ candidates, decision, request, createdAt, selected, onSelect }: OptionCardsProps) {
  const [main, ...others] = decision.picks;
  const best = candidates[main.index];
  const arrival = arrivalFor(best, request, createdAt);
  const goals = cardGoals(candidates, decision);
  const reason = explain(candidates, decision, main.index);
  const hours = voyageHours(best);
  const late = candidates.length - decision.pool.length;
  const note =
    decision.deadline === 'met'
      ? `Picked only from the ${decision.pool.length} of ${candidates.length} options that arrive by the deadline.${
          late ? ` The ${late} late one${late === 1 ? ' is' : 's are'} marked in the chart and table.` : ''
        }`
      : DEADLINE_NOTES[decision.deadline];

  const stub = (
    <>
      <p className="text-[13px] opacity-70">Operating cost</p>
      <p className="break-words font-serif text-[clamp(36px,4vw,48px)] leading-tight">
        {money(best.objectives.operating_cost)}
      </p>
      {arrival && (
        <p className="mt-5 flex items-start gap-2 text-sm">
          {arrival.onTime ? (
            <Check size={16} className="mt-1 shrink-0" aria-hidden="true" />
          ) : (
            <TriangleAlert size={16} className="mt-1 shrink-0" aria-hidden="true" />
          )}
          <span>
            <span className="font-semibold">{arrival.verdict}</span>
            <span className="block opacity-70">Arrives {dateText(arrival.time)}</span>
          </span>
        </p>
      )}
      {selected !== main.index && (
        <button
          type="button"
          onClick={() => onSelect(main.index)}
          className="mt-8 min-h-12 cursor-pointer self-start border border-panel-foreground px-7 py-3 text-sm font-medium transition-colors duration-200 hover:bg-panel-foreground hover:text-panel focus-visible:outline-panel-foreground print:hidden"
        >
          Show details
        </button>
      )}
    </>
  );

  return (
    <>
      <div className="flex flex-col gap-4">
        {note && (
          <p
            role={decision.deadline === 'missed' ? 'alert' : undefined}
            className={`border px-5 py-4 text-sm font-semibold text-foreground ${
              decision.deadline === 'missed' ? 'border-destructive bg-destructive/10' : 'border-border bg-card'
            }`}
          >
            {note}
          </p>
        )}
        <Ticket label="Recommended option" stub={stub}>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-medium">
            <ShapeMark shape="square" size={12} />
            {main.titles.map((title) => TITLE_LABELS[title]).join(' · ')}
          </p>
          <h2 className="mt-4 text-[clamp(28px,3.4vw,38px)]">
            {vesselName(best.vessel)} on {fuelText(best)} at {speedText(best.speed)}
          </h2>
          <p className="mt-2 text-sm opacity-70">{routeName(best, request)}</p>

          <dl className="mt-9 grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-3">
            {goals
              .filter((key) => key !== 'operating_cost')
              .map((key) => (
                <div key={key} className="min-w-0">
                  <dt className="text-[13px] opacity-70">{goalLabel(key)}</dt>
                  <dd className="mt-1">
                    <span className="font-serif text-[30px] leading-tight">
                      {formatObjective(key, best.objectives[key])}
                    </span>
                    {unitOf(key) && <span className="ml-1.5 text-[13px] opacity-70">{unitOf(key)}</span>}
                    {isLow(key, best.objectives[key]) && <span className="block text-[13px] font-semibold">Low</span>}
                  </dd>
                </div>
              ))}
            <div className="min-w-0">
              <dt className="text-[13px] opacity-70">Voyage time</dt>
              <dd className="mt-1">
                <span className="font-serif text-[30px] leading-tight">{hours === null ? '—' : number(hours / 24, 1)}</span>
                {hours !== null && <span className="ml-1.5 text-[13px] opacity-70">days</span>}
                <span className="block text-[13px] opacity-70">
                  {hours === null ? 'Not recorded for this run' : durationText(hours).split(' (')[0]}
                </span>
              </dd>
            </div>
          </dl>

          <div className="mt-9 space-y-1 border-t border-panel-foreground/30 pt-6 text-sm">
            <p className="opacity-70">{reason.scope}</p>
            {reason.wins.length > 0 && (
              <p>
                <span className="font-semibold">Better:</span> {reason.wins.join(', ')}.
              </p>
            )}
            {reason.gives.length > 0 && (
              <p>
                <span className="font-semibold">Worse:</span> {reason.gives.join(', ')}.
              </p>
            )}
            <p className="pt-2 text-[13px] opacity-70">
              {decision.pool.length > 1 && decision.varying.length > 0
                ? 'Closest to the best value on every goal that differs, all weighted equally.'
                : 'Cost, emissions and voyage time are model estimates.'}
            </p>
          </div>
        </Ticket>
      </div>

      {others.length > 0 && (
        <section aria-labelledby="alternatives-heading" className="mt-12">
          <h2 id="alternatives-heading" className="mb-6 text-[34px]">
            Alternatives
          </h2>
          <ul className={`grid divide-y divide-foreground border border-foreground bg-card md:divide-x md:divide-y-0 ${COLUMNS[others.length]}`}>
            {others.map(({ index, titles }) => {
              const option = candidates[index];
              const eta = arrivalFor(option, request, createdAt);
              const time = voyageHours(option);
              const title = titles[0] as Exclude<Title, 'recommended'>;
              const key = HEADLINE[title];
              const shape = TITLE_SHAPES[title];
              return (
                <li key={index} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelect(index)}
                    aria-pressed={selected === index}
                    className={`relative flex h-full w-full cursor-pointer flex-col gap-6 p-7 text-left transition-colors duration-200 hover:bg-muted focus-visible:-outline-offset-4 sm:p-8 ${
                      selected === index ? 'bg-muted' : ''
                    }`}
                  >
                    <ShapeMark shape={shape} size={68} className={`absolute text-stone ${CORNER[shape]}`} />
                    <span className="relative min-h-16 pr-20 font-serif text-[25px] leading-tight text-foreground">
                      {titles.map((t) => TITLE_LABELS[t]).join(' · ')}
                    </span>
                    <span className="relative mt-auto break-words font-serif text-[36px] leading-tight text-foreground">
                      {headline(key, option.objectives[key])}
                      {key === 'reliability' && <span className="ml-2 font-sans text-[13px] text-muted-foreground">reliability</span>}
                    </span>
                    <span className="text-sm text-foreground">
                      {vesselName(option.vessel)} · {fuelText(option)} · {speedText(option.speed)}
                      <span className="block text-muted-foreground">{routeName(option, request)}</span>
                    </span>
                    <span className="flex flex-col gap-2 border-t border-border pt-4 text-[13px]">
                      {goals
                        .filter((goal) => goal !== key)
                        .map((goal) => (
                          <span key={goal} className="flex justify-between gap-3">
                            <span className="text-muted-foreground">{goalLabel(goal)}</span>
                            <span className={`text-right ${isLow(goal, option.objectives[goal]) ? 'text-destructive' : 'text-foreground'}`}>
                              {isLow(goal, option.objectives[goal]) && 'low '}
                              {formatObjective(goal, option.objectives[goal])} {unitOf(goal)}
                            </span>
                          </span>
                        ))}
                      <span className="flex justify-between gap-3">
                        <span className="text-muted-foreground">Voyage time</span>
                        <span className="text-foreground">{time === null ? '—' : `${number(time / 24, 1)} days`}</span>
                      </span>
                      {eta && (
                        <span className={`font-semibold ${eta.onTime ? 'text-foreground' : 'text-destructive'}`}>{eta.verdict}</span>
                      )}
                    </span>
                    <span className="text-[13px] font-semibold underline underline-offset-4">
                      {selected === index ? 'Showing details' : 'Show details'}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
