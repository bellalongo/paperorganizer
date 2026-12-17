/**
 * A faint ASCII starfield behind every page, like an old terminal screensaver: twinkling stars plus
 * two occasional shooting stars in the margins. Positions come from a fixed seed, so
 * server and client render the same thing and nothing jumps between pages.
 */
import type { CSSProperties } from "react";

const GLYPHS = ["·", "·", "·", ".", ".", "*", "+", "✦", "✧", "⋆", "˖"];

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const r = rng(42);

const STARS = Array.from({ length: 190 }, () => {
  const glyph = GLYPHS[Math.floor(r() * GLYPHS.length)];
  return {
    glyph,
    left: r() * 100,
    top: r() * 100,
    size: glyph === "·" || glyph === "." ? 14 + r() * 8 : 9 + r() * 10,
    opacity: 0.35 + r() * 0.55,
    twinkle: r() < 0.55,
    duration: 1.8 + r() * 3.4,
    delay: r() * 5,
  };
});

// Two shooting stars, in the side margins so the cards don't hide them; each crosses once per cycle.
const SHOOTERS = [
  { top: 10, left: 1, duration: 16, delay: 4 },
  { top: 52, left: 79, duration: 21, delay: 12 },
];

export function Starfield() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {STARS.map((s, i) => (
        <span
          key={i}
          className={`star ${s.twinkle ? "twinkle" : ""}`}
          style={
            {
              left: `${s.left.toFixed(2)}%`,
              top: `${s.top.toFixed(2)}%`,
              fontSize: `${s.size.toFixed(1)}px`,
              opacity: s.opacity.toFixed(2),
              "--o": s.opacity.toFixed(2),
              animationDuration: `${s.duration.toFixed(2)}s`,
              animationDelay: `${s.delay.toFixed(2)}s`,
            } as CSSProperties
          }
        >
          {s.glyph}
        </span>
      ))}
      {SHOOTERS.map((s, i) => (
        <span
          key={`shoot-${i}`}
          className="shooting-star"
          style={{
            top: `${s.top}%`,
            left: `${s.left}%`,
            animationDuration: `${s.duration}s`,
            animationDelay: `${s.delay}s`,
          }}
        >
          <span className="shooting-tail" />
          <span className="shooting-head" />
        </span>
      ))}
    </div>
  );
}
