import { LoadingState as LoadingBox } from './ui/states';

export default function LoadingState() {
  return (
    <LoadingBox
      title="Running QPSO + NSGA-II optimization…"
      hint="Searching vessel, route, speed and fuel combinations. This can take several seconds."
    />
  );
}
