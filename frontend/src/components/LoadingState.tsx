import { LoadingState as LoadingBox } from './ui/states';

export default function LoadingState() {
  return (
    <LoadingBox
      title="Running QPSO + NSGA-II optimization…"
      hint="This can take several seconds."
    />
  );
}
