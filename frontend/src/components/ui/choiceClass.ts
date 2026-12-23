/** Wrapper for a row of separate choice buttons. */
export const choiceGroupClass = 'flex flex-wrap gap-3';

/**
 * One choice button. Use it on a <button aria-pressed>, or on a <span> that
 * follows an `sr-only peer` radio or checkbox inside a <label>.
 */
export const choiceClass =
  'flex min-h-11 min-w-24 cursor-pointer items-center justify-center gap-2 border border-foreground px-5 py-2 text-sm font-medium text-foreground transition-colors duration-200 hover:bg-muted ' +
  'aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary ' +
  'peer-checked:bg-primary peer-checked:text-primary-foreground peer-checked:hover:bg-primary ' +
  'peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-[3px] peer-focus-visible:outline-ring ' +
  'disabled:cursor-not-allowed disabled:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50';
