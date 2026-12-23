import { ChevronRight, History as HistoryIcon } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { buttonClass } from '../components/ui/buttonClass';
import PageHeader from '../components/ui/PageHeader';
import Panel from '../components/ui/Panel';
import { EmptyState } from '../components/ui/states';
import { listRuns, MAX_RUNS } from '../lib/runs';

export default function History() {
  const [runs] = useState(listRuns);

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <PageHeader title="History" description={`The last ${MAX_RUNS} runs, saved in this browser.`} />
      {runs.length === 0 ? (
        <EmptyState
          title="No saved runs"
          icon={<HistoryIcon size={28} aria-hidden="true" />}
          action={
            <Link to="/plan" className={buttonClass()}>
              Plan a voyage
            </Link>
          }
        >
          Each optimization you run is listed here.
        </EmptyState>
      ) : (
        <Panel padded={false}>
          <ul className="divide-y divide-border">
            {runs.map((run) => {
              const { origin, destination, cargo_tonnes } = run.request.constraints ?? {};
              const count = run.candidates.length;
              return (
                <li key={run.id}>
                  <Link
                    to={`/results?run=${run.id}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 transition-colors duration-200 hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-foreground">
                        {origin && destination ? `${origin} to ${destination}` : 'Open route'}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {new Date(run.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                        {cargo_tonnes != null && ` · ${cargo_tonnes.toLocaleString()} t cargo`}
                        {` · ${count} option${count === 1 ? '' : 's'}`}
                      </span>
                    </span>
                    <ChevronRight size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
    </div>
  );
}
