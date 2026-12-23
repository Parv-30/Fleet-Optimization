import { Link } from 'react-router-dom';
import RecentRuns from '../components/home/RecentRuns';
import { buttonClass } from '../components/ui/buttonClass';
import Emblem from '../components/ui/Emblem';
import { pageClass } from '../components/ui/pageClass';

export default function Home() {
  return (
    <div className={pageClass}>
      <div className="grid items-center gap-12 md:grid-cols-[minmax(0,1fr)_minmax(0,420px)] md:gap-14">
        <div className="min-w-0">
          <h1 className="text-[clamp(44px,7vw,80px)] leading-[1.05] text-foreground">Voyage planner</h1>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link to="/plan" className={buttonClass()}>
              Plan a voyage
            </Link>
            <Link to="/method" className={buttonClass('secondary')}>
              Method and limits
            </Link>
          </div>
        </div>
        <Emblem className="max-w-[420px]" />
      </div>
      <RecentRuns />
    </div>
  );
}
