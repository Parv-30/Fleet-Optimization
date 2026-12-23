import { FileText, FolderOpen, Pencil, Trash2 } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { decide, groupVoyages } from '../../lib/reasoning';
import type { Run } from '../../lib/runs';
import { dateText, fuelText, number, routeName, speedText, vesselName } from '../results/format';
import Button from '../ui/Button';
import { buttonClass } from '../ui/buttonClass';

/** The run's voyage and recommendation, both as Results first shows them. */
function summarise({ request, candidates, createdAt }: Run) {
  const { origin, destination } = request.constraints ?? {};
  const requested = origin && destination ? `${origin} → ${destination}` : null;
  if (candidates.length === 0) {
    return { voyage: requested ?? 'Open route', recommended: null };
  }
  const voyages = groupVoyages(candidates, request);
  const shown = voyages[0].indices.map((i) => candidates[i]);
  const best = shown[decide(shown, request, createdAt).recommended];
  const text = `${vesselName(best.vessel)} on ${fuelText(best)} at ${speedText(best.speed)}, ${routeName(best, request)}`;
  return {
    voyage: voyages.length > 1 ? `${voyages.length} voyages, first: ${voyages[0].label}` : voyages[0].label,
    recommended: text,
  };
}

export default function RunItem({ run, onDelete }: { run: Run; onDelete: (run: Run, voyage: string) => void }) {
  const { voyage, recommended } = useMemo(() => summarise(run), [run]);
  const { cargo_tonnes: cargo, delivery_deadline: deadline } = run.request.constraints ?? {};
  const id = encodeURIComponent(run.id);
  const count = run.candidates.length;
  const due = Date.parse(deadline ?? '');
  const made = dateText(run.createdAt);
  // Tells apart the repeated buttons of different runs.
  const name = `${voyage}, run ${made}`;

  return (
    <li className="flex flex-col gap-3 px-4 py-4 xl:flex-row xl:items-center xl:justify-between">
      <div className="min-w-0">
        <h2 className="text-sm font-bold text-foreground">{voyage}</h2>
        <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs">
          {[
            ['Run', made],
            ['Cargo', cargo != null ? `${number(cargo)} t` : 'Not given'],
            ['Deadline', Number.isNaN(due) ? 'None' : dateText(due)],
            ['Options', number(count)],
          ].map(([label, value]) => (
            <div key={label} className="flex gap-1">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-medium text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-1 text-sm text-muted-foreground">
          {recommended ? (
            <>
              <span className="font-semibold text-foreground">Recommended:</span> {recommended}
            </>
          ) : (
            'No options were returned.'
          )}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <Link to={`/results?run=${id}`} aria-label={`Open ${name}`} className={buttonClass('primary', 'sm')}>
          <FolderOpen size={14} aria-hidden="true" />
          Open
        </Link>
        <Link to={`/plan?run=${id}`} aria-label={`Edit ${name}`} className={buttonClass('secondary', 'sm')}>
          <Pencil size={14} aria-hidden="true" />
          Edit
        </Link>
        {count > 0 && (
          <Link to={`/report?run=${id}`} aria-label={`Report for ${name}`} className={buttonClass('secondary', 'sm')}>
            <FileText size={14} aria-hidden="true" />
            Report
          </Link>
        )}
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Delete ${name}`}
          onClick={() => onDelete(run, voyage)}
          icon={<Trash2 size={14} aria-hidden="true" />}
        >
          Delete
        </Button>
      </div>
    </li>
  );
}
