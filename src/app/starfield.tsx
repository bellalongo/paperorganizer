/**
 * A faint ASCII starfield behind every page, like an old terminal screensaver: twinkling stars plus
 * the occasional shooting star (a dotted trail, no gradients). Positions come from a fixed seed, so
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

// Each shooting star crosses part of the screen once per cycle, at different times.
const SHOOTERS = Array.from({ length: 5 }, (_, i) => ({
  top: 4 + r() * 50,
  left: -5 + r() * 60,
  duration: 9 + r() * 10,
  delay: i * 3.1 + r() * 2,
}));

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
    </div>
  );
}

/** Shooting stars fly over the page (they can't be clicked, and each is visible for about a second). */
export function ShootingStars() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {SHOOTERS.map((s, i) => (
        <span
          key={`shoot-${i}`}
          className="shooting-star"
          style={{
            top: `${s.top.toFixed(2)}%`,
            left: `${s.left.toFixed(2)}%`,
            animationDuration: `${s.duration.toFixed(2)}s`,
            animationDelay: `${s.delay.toFixed(2)}s`,
          }}
        >
          {[0.08, 0.14, 0.2, 0.28, 0.36, 0.46, 0.58, 0.72, 0.86].map((o, j) => (
            <span key={j} style={{ opacity: o }}>
              {j < 5 ? "·" : "•"}
            </span>
          ))}
          <span className="text-accent text-[22px] leading-none">✦</span>
        </span>
      ))}
    </div>
  );
}
