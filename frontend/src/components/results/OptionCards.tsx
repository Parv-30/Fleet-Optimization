import { Check, Clock, TriangleAlert } from 'lucide-react';
import { OBJECTIVE_META, type ObjectiveKey, type OptimizationCandidate, type OptimizationRequest } from '../../types';
import { explain, isLow, TITLE_LABELS, type Decision, type Title } from '../../lib/reasoning';
import Button from '../ui/Button';
import Stat from '../ui/Stat';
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
  type Arrival,
} from './format';

interface OptionCardsProps {
  candidates: OptimizationCandidate[];
  decision: Decision;
  request: OptimizationRequest;
  createdAt: string;
  selected: number;
  onSelect: (index: number) => void;
}

function Badge({ title }: { title: Title }) {
  return (
    <span
      className={`rounded-md px-2 py-0.5 text-xs font-bold ${
        title === 'recommended' ? 'bg-accent text-accent-foreground' : 'bg-muted text-foreground'
      }`}
    >
      {TITLE_LABELS[title]}
    </span>
  );
}

export function ArrivalNote({ arrival }: { arrival: Arrival }) {
  const Icon = arrival.onTime ? Check : TriangleAlert;
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 text-sm">
      <Icon size={15} className={arrival.onTime ? 'text-accent' : 'text-destructive'} aria-hidden="true" />
      <span className={`font-semibold ${arrival.onTime ? 'text-foreground' : 'text-destructive'}`}>{arrival.verdict}</span>
      <span className="text-muted-foreground">arrives {dateText(arrival.time)}</span>
    </p>
  );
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

export default function OptionCards({ candidates, decision, request, createdAt, selected, onSelect }: OptionCardsProps) {
  const [main, ...others] = decision.picks;
  const best = candidates[main.index];
  const arrival = arrivalFor(best, request, createdAt);
  const goals = cardGoals(candidates, decision);
  const reason = explain(candidates, decision, main.index);
  const [first, ...rest] = main.titles;
  const late = candidates.length - decision.pool.length;
  const note =
    decision.deadline === 'met'
      ? `Picked only from the ${decision.pool.length} of ${candidates.length} options that arrive by the deadline.${
          late ? ` The ${late} late one${late === 1 ? ' is' : 's are'} marked in the chart and table.` : ''
        }`
      : DEADLINE_NOTES[decision.deadline];

  return (
    <div className="flex flex-col gap-3">
      {note && (
        <p
          role={decision.deadline === 'missed' ? 'alert' : undefined}
          className={`rounded-xl border px-4 py-3 text-sm font-semibold text-foreground ${
            decision.deadline === 'missed' ? 'border-destructive bg-destructive/10' : 'border-border bg-card'
          }`}
        >
          {note}
        </p>
      )}
      <div className={`grid gap-4 ${others.length ? 'xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : ''}`}>
        <section aria-labelledby="recommended-heading" className="min-w-0 self-start rounded-xl border-2 border-accent bg-card p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge title={first} />
            {rest.map((title) => (
              <Badge key={title} title={title} />
            ))}
          </div>
          <h2 id="recommended-heading" className="mt-3 text-xl font-bold text-foreground sm:text-2xl">
            {vesselName(best.vessel)} on {fuelText(best)} at {speedText(best.speed)}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{routeName(best, request)}</p>
          <div className="mt-3 space-y-1 text-sm text-foreground sm:text-base">
            <p className="text-muted-foreground">{reason.scope}</p>
            {reason.wins.length > 0 && (
              <p>
                <span className="font-bold">Wins on:</span> {reason.wins.join(', ')}.
              </p>
            )}
            {reason.gives.length > 0 && (
              <p>
                <span className="font-bold">Gives up:</span> {reason.gives.join(', ')}.
              </p>
            )}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {goals.map((key) => (
              <Stat
                key={key}
                label={goalLabel(key)}
                value={formatObjective(key, best.objectives[key])}
                unit={unitOf(key) || undefined}
              />
            ))}
            <Stat
              label="Voyage time"
              icon={<Clock size={13} aria-hidden="true" />}
              value={voyageHours(best) === null ? '—' : number(voyageHours(best)! / 24, 1)}
              unit={voyageHours(best) === null ? undefined : 'days'}
              hint={voyageHours(best) === null ? 'Not recorded for this run' : durationText(voyageHours(best)).split(' (')[0]}
            />
          </div>

          {arrival && (
            <div className="mt-3">
              <ArrivalNote arrival={arrival} />
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
            <p className="max-w-xl text-xs text-muted-foreground">
              {decision.pool.length > 1 && decision.varying.length > 0
                ? 'A balanced pick, not the only right answer: it sits closest to the best value of every goal that differs, all weighted equally.'
                : 'Cost, emissions and voyage time are model estimates.'}
            </p>
            {selected !== main.index && (
              <Button variant="secondary" size="sm" onClick={() => onSelect(main.index)}>
                Show details
              </Button>
            )}
          </div>
        </section>

        {others.length > 0 && (
          <ul aria-label="Best on a single goal" className="grid min-w-0 content-start gap-3 md:grid-cols-3 xl:grid-cols-1">
            {others.map(({ index, titles }) => {
              const option = candidates[index];
              const eta = arrivalFor(option, request, createdAt);
              const hours = voyageHours(option);
              return (
                <li key={index} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelect(index)}
                    aria-pressed={selected === index}
                    className={`flex h-full w-full cursor-pointer flex-col items-stretch gap-1 rounded-xl border bg-card p-3 text-left shadow-sm transition-colors duration-200 hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      selected === index ? 'border-accent ring-1 ring-accent' : 'border-border'
                    }`}
                  >
                    <span className="flex flex-wrap gap-1">
                      {titles.map((title) => (
                        <Badge key={title} title={title} />
                      ))}
                    </span>
                    <span className="text-sm font-bold text-foreground">
                      {vesselName(option.vessel)} · {fuelText(option)} · {speedText(option.speed)}
                    </span>
                    <span className="text-xs text-muted-foreground">{routeName(option, request)}</span>
                    {goals.map((key) => (
                      <span key={key} className="flex justify-between gap-2 text-xs">
                        <span className="text-muted-foreground">{goalLabel(key)}</span>
                        <span className={`font-data ${isLow(key, option.objectives[key]) ? 'text-destructive' : 'text-foreground'}`}>
                          {isLow(key, option.objectives[key]) && 'low '}
                          {formatObjective(key, option.objectives[key])} {unitOf(key)}
                        </span>
                      </span>
                    ))}
                    <span className="flex justify-between gap-2 text-xs">
                      <span className="text-muted-foreground">Voyage time</span>
                      <span className="font-data text-foreground">{hours === null ? '—' : `${number(hours / 24, 1)} days`}</span>
                    </span>
                    {eta && (
                      <span className={`text-xs font-semibold ${eta.onTime ? 'text-foreground' : 'text-destructive'}`}>{eta.verdict}</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
