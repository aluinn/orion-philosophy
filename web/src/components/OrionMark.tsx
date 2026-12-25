// The Orion constellation, as drawn on orioncognition.co.uk. Rigel (bottom right) is blue.

const LINES = [
  [50, 12, 30, 35],
  [50, 12, 69, 38],
  [30, 35, 42, 73],
  [69, 38, 58, 67],
  [42, 73, 50, 70],
  [50, 70, 58, 67],
  [42, 73, 35, 113],
  [58, 67, 73, 108],
];

const STARS: [number, number, number][] = [
  [50, 12, 1.1],
  [30, 35, 2.2],
  [69, 38, 1.5],
  [42, 73, 1.5],
  [50, 70, 1.6],
  [58, 67, 1.4],
  [35, 113, 1.4],
  [73, 108, 2.1],
];

export function OrionMark({ className = "", animate = false }: { className?: string; animate?: boolean }) {
  return (
    <svg viewBox="0 0 100 140" className={className} aria-hidden="true" fill="none">
      {LINES.map(([x1, y1, x2, y2], i) => (
        <line
          key={i}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke="currentColor"
          strokeOpacity={0.4}
          strokeWidth={0.3}
          pathLength={1}
          className={animate ? "oc-draw" : undefined}
          style={animate ? { animationDelay: `${0.35 + i * 0.05}s` } : undefined}
        />
      ))}
      {STARS.map(([cx, cy, r], i) => (
        <circle
          key={i}
          cx={cx}
          cy={cy}
          r={r}
          fill={i === STARS.length - 1 ? "var(--color-accent)" : "currentColor"}
          className={animate ? "oc-star" : undefined}
          style={animate ? { animationDelay: `${0.09 + i * 0.03}s` } : undefined}
        />
      ))}
    </svg>
  );
}
