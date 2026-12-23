import { History as HistoryIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import DeleteDialog from '../components/history/DeleteDialog';
import RunItem from '../components/history/RunItem';
import { buttonClass } from '../components/ui/buttonClass';
import PageHeader from '../components/ui/PageHeader';
import Panel from '../components/ui/Panel';
import { EmptyState } from '../components/ui/states';
import { deleteRun, listRuns, MAX_RUNS, type Run } from '../lib/runs';

export default function History() {
  const [runs, setRuns] = useState(listRuns);
  const [doomed, setDoomed] = useState<{ run: Run; voyage: string }>();

  const [announcement, setAnnouncement] = useState('');
  const root = useRef<HTMLDivElement>(null);
  // Position of the deleted run, until focus has moved off its removed button.
  const deletedAt = useRef<number | null>(null);

  useEffect(() => {
    const index = deletedAt.current;
    if (index === null) return;
    deletedAt.current = null;
    // The run that took its place, else the one before, else "Plan a voyage".
    const rows = root.current?.querySelectorAll('li');
    const target = rows?.length ? rows[Math.min(index, rows.length - 1)] : root.current;
    target?.querySelector('a')?.focus();
  }, [runs]);

  const confirmDelete = (id: string, voyage: string) => {
    deletedAt.current = runs.findIndex((run) => run.id === id);
    setAnnouncement(`Deleted the run ${voyage}.`);
    deleteRun(id);
    setRuns(listRuns());
    setDoomed(undefined);
  };

  return (
    <div ref={root} className="mx-auto flex max-w-[1400px] flex-col gap-4 px-4 py-6 sm:px-6">
      {/* Always present, so that its changes are announced. */}
      <p role="status" className="sr-only">
        {announcement}
      </p>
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
            {runs.map((run) => (
              <RunItem key={run.id} run={run} onDelete={(r, voyage) => setDoomed({ run: r, voyage })} />
            ))}
          </ul>
        </Panel>
      )}
      {doomed && (
        <DeleteDialog
          voyage={doomed.voyage}
          createdAt={doomed.run.createdAt}
          onConfirm={() => confirmDelete(doomed.run.id, doomed.voyage)}
          onCancel={() => setDoomed(undefined)}
        />
      )}
    </div>
  );
}
