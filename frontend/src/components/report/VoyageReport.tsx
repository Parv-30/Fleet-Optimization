import { useMemo } from 'react';
import { decide, explain, TITLE_LABELS, whyConstant, type Decision } from '../../lib/reasoning';
import { OBJECTIVE_KEYS, OBJECTIVE_META, type OptimizationCandidate, type OptimizationRequest } from '../../types';
import Panel from '../ui/Panel';
import ShapeMark from '../ui/ShapeMark';
import { TITLE_SHAPES } from '../results/shapes';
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
  vesselCapacity,
  vesselName,
  voyageHours,
  withUnit,
} from '../results/format';
import { CELL, HEAD, TABLE } from './table';

interface Props {
  /** Voyage name, shown when the report covers more than one. */
  label?: string;
  candidates: OptimizationCandidate[];
  request: OptimizationRequest;
  createdAt: string;
}

// Same wording as the Results screen (components/results/OptionCards.tsx).
function deadlineNote(decision: Decision, total: number): string {
  const late = total - decision.pool.length;
  switch (decision.deadline) {
    case 'met':
      return `Picked only from the ${decision.pool.length} of ${total} options that arrive by the deadline.${
        late ? ` The ${late} late one${late === 1 ? ' is' : 's are'} marked in the table of all options.` : ''
      }`;
    case 'missed':
      return 'No option meets the delivery deadline. The options below all arrive late.';
    case 'unknown':
      return 'This run has no voyage times, so the delivery deadline could not be checked.';
    default:
      return 'No delivery deadline was set.';
  }
}

/** Recommendation, single-goal winners and every option of one voyage. */
export default function VoyageReport({ label, candidates, request, createdAt }: Props) {
  const decision = useMemo(() => decide(candidates, request, createdAt), [candidates, request, createdAt]);
  const [main, ...others] = decision.picks;
  const best = candidates[main.index];
  const reason = explain(candidates, decision, main.index);
  const arrival = arrivalFor(best, request, createdAt);
  const hasDeadline = decision.deadline !== 'none';

  // Most to least balanced, options that can be picked first, as on Results.
  const order = useMemo(() => {
    const rank = (i: number) => decision.distance[i] + (decision.pool.includes(i) ? 0 : 1000);
    return candidates.map((_, i) => i).sort((a, b) => rank(a) - rank(b));
  }, [candidates, decision]);

  const days = (c: OptimizationCandidate) => {
    const hours = voyageHours(c);
    return hours === null ? '—' : number(hours / 24, 1);
  };

  return (
    <>
      <Panel title={label ? `Recommendation: ${label}` : 'Recommendation'} className="report-section">
        <p className={`text-sm font-semibold ${decision.deadline === 'missed' ? 'text-destructive' : 'text-foreground'}`}>
          {deadlineNote(decision, candidates.length)}
        </p>
        <p className="mt-5 flex items-center gap-2 text-[13px] font-medium text-foreground">
          <ShapeMark shape="square" size={12} />
          {main.titles.map((t) => TITLE_LABELS[t]).join(' · ')}
        </p>
        <h3 className="mt-2 text-[26px] text-foreground">
          {vesselName(best.vessel)} on {fuelText(best)} at {speedText(best.speed)}
        </h3>
        <p className="text-sm text-muted-foreground">
          {[routeName(best, request), vesselCapacity(best.vessel)].filter(Boolean).join(' · ')}
        </p>
        <div className="mt-4 space-y-1 text-sm text-foreground">
          <p>{reason.scope}</p>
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
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-border pt-5 text-sm sm:grid-cols-4">
          {OBJECTIVE_KEYS.map((key) => (
            <div key={key}>
              <dt className="text-xs text-muted-foreground">{OBJECTIVE_META[key].label}</dt>
              <dd className="font-data text-foreground">
                {withUnit(key, best.objectives[key])}
                {!unitOf(key) && ' (0-1)'}
              </dd>
            </div>
          ))}
          <div>
            <dt className="text-xs text-muted-foreground">Voyage time</dt>
            <dd className="font-data text-foreground">{durationText(voyageHours(best))}</dd>
          </div>
          {hasDeadline && (
            <div>
              <dt className="text-xs text-muted-foreground">Deadline</dt>
              <dd className="font-semibold text-foreground">
                {arrival ? `${arrival.verdict}, arrives ${dateText(arrival.time)}` : 'Cannot tell'}
              </dd>
            </div>
          )}
        </dl>
        <p className="mt-5 text-xs text-muted-foreground">
          {decision.pool.length > 1 && decision.varying.length > 0
            ? 'Closest to the best value on every goal that differs, all weighted equally.'
            : 'Cost, emissions and voyage time are model estimates.'}
        </p>

        {others.length > 0 && (
          <div className="mt-8">
            <h3 className="mb-3 text-xl text-foreground">Alternatives</h3>
            <ul className="space-y-4 text-sm">
              {others.map(({ index, titles }) => {
                const c = candidates[index];
                const eta = arrivalFor(c, request, createdAt);
                return (
                  <li key={index} className="report-row flex gap-3">
                    <ShapeMark shape={TITLE_SHAPES[titles[0]]} size={12} className="mt-1.5 text-foreground" />
                    <div className="min-w-0">
                    <p className="text-foreground">
                      <span className="font-bold">{titles.map((t) => TITLE_LABELS[t]).join(', ')}:</span>{' '}
                      {vesselName(c.vessel)} on {fuelText(c)} at {speedText(c.speed)}, {routeName(c, request)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {[
                        `Cost ${withUnit('operating_cost', c.objectives.operating_cost)}`,
                        `emissions ${withUnit('lifecycle_ghg', c.objectives.lifecycle_ghg)}`,
                        `reliability ${formatObjective('reliability', c.objectives.reliability)}`,
                        `voyage time ${durationText(voyageHours(c))}`,
                        eta?.verdict,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </Panel>

      {candidates.length > 1 && (
        <Panel
          title={`All options${label ? `: ${label}` : ''} (${candidates.length})`}
          description="Ordered from most to least balanced."
          className="report-section report-long"
        >
          {decision.constant.length > 0 && (
            <div className="mb-5 text-xs text-muted-foreground">
              <p className="font-bold text-foreground">Left out below because every option is the same</p>
              <ul className="list-disc pl-4">
                {decision.constant.map((key) => (
                  <li key={key}>
                    {OBJECTIVE_META[key].label}: {whyConstant(key, candidates, request.constraints?.cargo_tonnes)}.
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className={TABLE}>
              <thead>
                <tr>
                  <th scope="col" className={HEAD}>Option</th>
                  <th scope="col" className={HEAD}>Speed (kn)</th>
                  {decision.varying.map((key) => (
                    <th key={key} scope="col" className={HEAD}>
                      {OBJECTIVE_META[key].label} ({unitOf(key) || '0-1'})
                    </th>
                  ))}
                  <th scope="col" className={HEAD}>Voyage time (days)</th>
                  {hasDeadline && <th scope="col" className={HEAD}>Deadline</th>}
                </tr>
              </thead>
              <tbody>
                {order.map((index) => {
                  const c = candidates[index];
                  const titles = decision.picks.find((p) => p.index === index)?.titles ?? [];
                  return (
                    <tr key={index}>
                      <th scope="row" className={`${CELL} min-w-44 text-left font-normal`}>
                        <span className="block font-semibold">
                          {titles.length > 0 && <ShapeMark shape={TITLE_SHAPES[titles[0]]} size={10} className="mr-2" />}
                          {vesselName(c.vessel)} · {fuelText(c)}
                        </span>
                        <span className="block text-xs text-muted-foreground">{routeName(c, request)}</span>
                        {titles.length > 0 && (
                          <span className="block text-xs font-bold">{titles.map((t) => TITLE_LABELS[t]).join(', ')}</span>
                        )}
                      </th>
                      <td className={`${CELL} font-data`}>{number(c.speed, 1)}</td>
                      {decision.varying.map((key) => (
                        <td key={key} className={`${CELL} font-data`}>
                          {formatObjective(key, c.objectives[key])}
                        </td>
                      ))}
                      <td className={`${CELL} font-data`}>{days(c)}</td>
                      {hasDeadline && <td className={CELL}>{arrivalFor(c, request, createdAt)?.verdict ?? 'Cannot tell'}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </>
  );
}
