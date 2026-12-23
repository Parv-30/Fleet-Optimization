import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { groupVoyages } from '../../lib/reasoning';
import { listRuns, type Run } from '../../lib/runs';
import { dateText } from '../results/format';
import { buttonClass } from '../ui/buttonClass';

const SHOWN = 5;

/** The same voyage label as History shows for the run. */
function voyageLabel({ request, candidates }: Run): string {
  const { origin, destination } = request.constraints ?? {};
  if (candidates.length === 0) return origin && destination ? `${origin} → ${destination}` : 'Open route';
  const voyages = groupVoyages(candidates, request);
  return voyages.length > 1 ? `${voyages.length} voyages, first: ${voyages[0].label}` : voyages[0].label;
}

/** The newest saved runs. Renders nothing when there are none. */
export default function RecentRuns() {
  const [runs] = useState(() => listRuns().slice(0, SHOWN));
  const titleId = useId();
  if (runs.length === 0) return null;

  return (
    <section aria-labelledby={titleId} className="min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-foreground pb-4">
        <h2 id={titleId} className="text-[32px] text-foreground">
          Recent runs
        </h2>
        <Link to="/history" className={buttonClass('secondary', 'sm')}>
          All runs
        </Link>
      </div>
      <ul>
        {runs.map((run) => (
          <li key={run.id} className="border-b border-border">
            <Link
              to={`/results?run=${run.id}`}
              className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-5 transition-colors duration-200 hover:bg-muted"
            >
              <span className="min-w-0 font-serif text-[19px] text-foreground">{voyageLabel(run)}</span>
              <span className="text-[13px] text-muted-foreground">{dateText(run.createdAt)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
