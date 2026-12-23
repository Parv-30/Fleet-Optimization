import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { groupVoyages } from '../../lib/reasoning';
import { listRuns, type Run } from '../../lib/runs';
import { dateText } from '../results/format';
import { buttonClass } from '../ui/buttonClass';
import Panel from '../ui/Panel';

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
  if (runs.length === 0) return null;

  return (
    <Panel
      title="Recent runs"
      padded={false}
      actions={
        <Link to="/history" className={buttonClass('ghost', 'sm')}>
          All runs
        </Link>
      }
    >
      <ul className="divide-y divide-border">
        {runs.map((run) => (
          <li key={run.id}>
            <Link
              to={`/results?run=${run.id}`}
              className="flex items-center justify-between gap-3 px-4 py-3 transition-colors duration-200 hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">
                  {voyageLabel(run)}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {dateText(run.createdAt)}
                </span>
              </span>
              <ChevronRight size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
