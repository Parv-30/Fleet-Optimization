import { Compass } from 'lucide-react';
import { EmptyState as EmptyBox } from './ui/states';

export default function EmptyState() {
  return (
    <EmptyBox title="No optimization run yet" icon={<Compass size={28} aria-hidden="true" />}>
      Plan a voyage and run the optimizer. Its recommended vessel, route, speed and fuel options
      will appear here.
    </EmptyBox>
  );
}
