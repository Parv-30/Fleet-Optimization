export type ButtonVariant = 'primary' | 'secondary' | 'ghost';
export type ButtonSize = 'sm' | 'md';

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'border-primary bg-primary text-primary-foreground hover:bg-transparent hover:text-foreground disabled:hover:bg-primary disabled:hover:text-primary-foreground',
  secondary:
    'border-foreground bg-transparent text-foreground hover:bg-primary hover:text-primary-foreground disabled:hover:bg-transparent disabled:hover:text-foreground',
  ghost: 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'min-h-10 px-4 py-2 text-[13px]',
  md: 'min-h-12 px-7 py-3 text-sm',
};

/** Button styling, also for <Link> elements that should look like buttons. */
export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md'): string {
  return `inline-flex cursor-pointer items-center justify-center gap-2 border font-medium transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${SIZES[size]}`;
}
