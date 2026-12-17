/**
 * A faint ASCII starfield behind every page, like an old terminal screensaver. Positions come from
 * a fixed seed, so server and client render the same thing and it never shifts between pages.
 */
const GLYPHS = ["·", "·", "·", ".", ".", "*", "+", "✦", "✧", "⋆"];

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const STARS = (() => {
  const r = rng(42);
  return Array.from({ length: 90 }, () => {
    const glyph = GLYPHS[Math.floor(r() * GLYPHS.length)];
    return {
      glyph,
      left: r() * 100,
      top: r() * 100,
      size: glyph === "·" || glyph === "." ? 14 + r() * 6 : 10 + r() * 8,
      opacity: 0.35 + r() * 0.5,
      twinkle: r() < 0.25,
      delay: r() * 3.2,
    };
  });
})();

export function Starfield() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {STARS.map((s, i) => (
        <span
          key={i}
          className={`star ${s.twinkle ? "twinkle" : ""}`}
          style={{
            left: `${s.left.toFixed(2)}%`,
            top: `${s.top.toFixed(2)}%`,
            fontSize: `${s.size.toFixed(1)}px`,
            opacity: s.opacity.toFixed(2),
            animationDelay: `${s.delay.toFixed(2)}s`,
          }}
        >
          {s.glyph}
        </span>
      ))}
    </div>
  );
}
