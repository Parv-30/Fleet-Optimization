export type Shape = 'square' | 'circle' | 'quarter' | 'half';

const PATHS: Record<Shape, string> = {
  square: 'M0 0H14V14H0Z',
  circle: 'M0 7A7 7 0 1 0 14 7A7 7 0 1 0 0 7Z',
  quarter: 'M0 0H14V14A14 14 0 0 1 0 0Z',
  half: 'M0 10.5A7 7 0 0 1 14 10.5Z',
};

interface ShapeMarkProps {
  shape: Shape;
  /** Pixel width and height. */
  size?: number;
  className?: string;
}

/** Decorative option mark in the current text colour. Pair it with a text label. */
export default function ShapeMark({ shape, size = 14, className = '' }: ShapeMarkProps) {
  return (
    <svg
      viewBox="0 0 14 14"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      className={`inline-block shrink-0 ${className}`}
    >
      <path d={PATHS[shape]} />
    </svg>
  );
}
