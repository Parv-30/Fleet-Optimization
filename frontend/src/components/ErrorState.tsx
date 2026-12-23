import { ErrorState as ErrorBox } from './ui/states';

export default function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <ErrorBox title="Optimization request failed" message={message} onRetry={onRetry} />;
}
