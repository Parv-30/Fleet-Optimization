// text-base below sm stops phones zooming in when a field is focused.
export const inputClass =
  'min-h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 py-1.5 text-base text-foreground transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60 sm:text-sm';
export const selectClass = `${inputClass} cursor-pointer`;
export const labelClass = 'text-xs font-semibold text-foreground';
export const hintClass = 'text-xs text-muted-foreground';
export const errorClass = 'text-xs font-medium text-destructive';
