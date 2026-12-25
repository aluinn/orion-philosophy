// A faint field of stars behind the page. Positions come from a seeded random
// generator, so the server-rendered HTML and the browser agree exactly.

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeStars(seed: number, count: number, minR: number, maxR: number) {
  const rand = seeded(seed);
  return Array.from({ length: count }, () => ({
    cx: +(rand() * 100).toFixed(2),
    cy: +(rand() * 100).toFixed(2),
    r: +(minR + rand() * (maxR - minR)).toFixed(3),
    twinkle: rand() < 0.12,
    delay: +(rand() * 4).toFixed(2),
  }));
}

const FAINT = makeStars(7, 220, 0.035, 0.07);
const BRIGHT = makeStars(23, 26, 0.08, 0.13);

export function Starfield() {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      <div className="starfield absolute inset-0">
        <svg className="absolute -inset-[4%] h-[108%] w-[108%]" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">
          <g opacity={0.5}>
            {FAINT.map((s, i) => (
              <circle key={i} cx={s.cx} cy={s.cy} r={s.r} fill="#fff" />
            ))}
          </g>
          <g opacity={0.7}>
            {BRIGHT.map((s, i) => (
              <circle
                key={i}
                cx={s.cx}
                cy={s.cy}
                r={s.r}
                fill="#fff"
                className={s.twinkle ? "twinkle" : undefined}
                style={s.twinkle ? { animationDelay: `${s.delay}s` } : undefined}
              />
            ))}
          </g>
        </svg>
      </div>
    </div>
  );
}
