import { escapeRegex } from "@/lib/relevance";

/** Wraps keyword matches (same whole-word rule as scoring) in <mark>. */
export function Highlight({ text, keywords }: { text: string; keywords: string[] }) {
  if (keywords.length === 0) return <>{text}</>;
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])(${[...keywords].sort((a, b) => b.length - a.length).map(escapeRegex).join("|")})`,
    "giu",
  );
  const parts = text.split(pattern);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="rounded-sm bg-yellow-200/70 px-0.5 text-inherit dark:bg-yellow-500/30">
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}
