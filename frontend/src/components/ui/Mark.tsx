/** The small logo mark: square, circle and half disc, in the current text colour. */
export default function Mark({ size = 24, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className}`}
    >
      <rect width="11" height="11" />
      <circle cx="18.5" cy="5.5" r="5.5" />
      <path d="M0 13h24a12 11 0 0 1-24 0Z" />
    </svg>
  );
}
