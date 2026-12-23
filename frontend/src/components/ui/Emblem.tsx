/** Decorative 3x3 composition of squares, quarter circles and half circles. */
export default function Emblem({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 420 420" aria-hidden="true" focusable="false" className={`block h-auto w-full ${className}`}>
      <rect width="420" height="420" fill="var(--color-sand)" />
      <path
        fill="var(--color-foreground)"
        d="M140 140H0A140 140 0 0 1 140 0ZM280 140V0A140 140 0 0 1 420 140ZM280 280H420A140 140 0 0 1 280 420ZM140 280V420A140 140 0 0 1 0 280Z"
      />
      <path
        fill="var(--color-stone)"
        d="M140 140A70 70 0 0 1 280 140ZM280 140A70 70 0 0 1 280 280ZM280 280A70 70 0 0 1 140 280ZM140 280A70 70 0 0 1 140 140Z"
      />
      <circle cx="210" cy="210" r="70" fill="var(--color-foreground)" />
      <circle cx="210" cy="210" r="22" fill="var(--color-background)" />
    </svg>
  );
}
