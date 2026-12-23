import { Link } from 'react-router-dom';
import RecentRuns from '../components/home/RecentRuns';
import { buttonClass } from '../components/ui/buttonClass';
import PageHeader from '../components/ui/PageHeader';
import Panel from '../components/ui/Panel';

export default function Home() {
  return (
    <div className="flex max-w-3xl flex-col gap-4 p-4 sm:p-6">
      <PageHeader
        title="Q-Fleet AI"
        description="Compare ship, route, speed and fuel choices for a cargo voyage."
      />
      <Panel title="How to start">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-foreground">
          <li>Pick an origin and destination port, or leave the route open.</li>
          <li>Set the cargo weight and any limits on vessel, speed, fuel or delivery date.</li>
          <li>Run it. You get a set of options with fuel, cost, time, emissions and three scores.</li>
        </ol>
        <p className="mt-3 text-sm text-muted-foreground">
          The figures are estimates from a model trained on synthetic data. Do not plan a real voyage with them.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/plan" className={buttonClass()}>
            Plan a voyage
          </Link>
          <Link to="/method" className={buttonClass('secondary')}>
            Method and limits
          </Link>
        </div>
      </Panel>
      <RecentRuns />
    </div>
  );
}
