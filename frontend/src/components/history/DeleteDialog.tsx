import { useId, useLayoutEffect, useRef } from 'react';
import { dateText } from '../results/format';
import Button from '../ui/Button';

interface Props {
  voyage: string;
  createdAt: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Modal while mounted. A native <dialog> gives the focus trap and Escape key. */
export default function DeleteDialog({ voyage, createdAt, onConfirm, onCancel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // Layout effect: its cleanup runs while the dialog is still in the page, so
  // closing it returns focus to the button that opened it.
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      className="print-hide m-auto w-[min(24rem,calc(100vw-2rem))] rounded-xl border border-border bg-card p-5 text-foreground shadow-lg backdrop:bg-black/50"
    >
      <h2 id={titleId} className="text-base font-bold">
        Delete this run?
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {voyage}, run {dateText(createdAt)}. It will be removed from this browser and cannot be restored.
      </p>
      <div className="mt-4 flex justify-end gap-2">
        {/* First, so that it has focus when the dialog opens. */}
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button onClick={onConfirm}>Delete run</Button>
      </div>
    </dialog>
  );
}
