import { ImageResponse } from "next/og";

// The preview card shown when someone shares a link to Winnow (texts, Slack, social).
export const alt = "Winnow: your daily astro-ph, notes, and annotations";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The site icon (ringed planet), drawn larger.
const planet = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><g transform="rotate(-20 16 16)"><path d="M3.5 16a12.5 4 0 0 1 25 0" fill="none" stroke="#f6d3a9" stroke-width="1.8" stroke-linecap="round"/><circle cx="16" cy="16" r="7.5" fill="#f0a097"/><path d="M9.2 13.6h13.6M8.6 17.4h14.8" stroke="#d97f86" stroke-width="1.1" stroke-linecap="round"/><path d="M28.5 16a12.5 4 0 0 1-25 0" fill="none" stroke="#f6d3a9" stroke-width="1.8" stroke-linecap="round"/></g></svg>`;

// A few fixed stars (same each build).
const stars = [
  [80, 70, 3], [210, 520, 2], [330, 120, 2], [470, 560, 3], [610, 60, 2], [760, 540, 2], [900, 90, 3],
  [1040, 500, 2], [1130, 160, 2], [150, 300, 2], [1120, 330, 3], [540, 300, 2], [700, 250, 2], [980, 260, 2],
];

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          padding: "0 96px",
          background: "linear-gradient(135deg, #281e45 0%, #3f2651 40%, #6e4084 75%, #a45d8f 100%)",
          color: "#fdd5c3",
          position: "relative",
        }}
      >
        {stars.map(([x, y, r], i) => (
          <div
            key={i}
            style={{ position: "absolute", left: x, top: y, width: r * 2, height: r * 2, borderRadius: r, background: "#fdd5c3", opacity: 0.7 }}
          />
        ))}
        <img src={`data:image/svg+xml,${encodeURIComponent(planet)}`} width={300} height={300} alt="" />
        <div style={{ display: "flex", flexDirection: "column", marginLeft: 64 }}>
          <div style={{ fontSize: 140, fontWeight: 700, letterSpacing: -4, color: "#ffffff", lineHeight: 1 }}>Winnow</div>
          <div style={{ fontSize: 40, marginTop: 24, color: "#f2a49b" }}>Your daily astro-ph,</div>
          <div style={{ fontSize: 40, color: "#f2a49b" }}>notes, and annotations.</div>
        </div>
      </div>
    ),
    size,
  );
}
