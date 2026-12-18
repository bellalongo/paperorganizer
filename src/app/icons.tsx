/** Small inline icons (no emoji). They inherit size from `className` and color from `currentColor`/`fill`. */
type IconProps = { className?: string; fill?: string; title?: string };

export function CommentIcon({ className = "h-4 w-4", fill = "none", title }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" className={className} aria-hidden={!title} role={title ? "img" : undefined}>
      {title && <title>{title}</title>}
      <path
        d="M4 3.5h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H9.2L5.6 17.3a.6.6 0 0 1-1-.47V14.5H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z"
        fill={fill}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M6 7.5h8M6 10.5h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function StickyIcon({ className = "h-4 w-4", fill = "none", title }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" className={className} aria-hidden={!title} role={title ? "img" : undefined}>
      {title && <title>{title}</title>}
      <path
        d="M4 2.75h12A1.25 1.25 0 0 1 17.25 4v8.5l-4.75 4.75H4A1.25 1.25 0 0 1 2.75 16V4A1.25 1.25 0 0 1 4 2.75Z"
        fill={fill}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M17.25 12.5H13.5a1 1 0 0 0-1 1v3.75" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

/** Five-point star: outlined, or filled when `filled`. */
export function StarIcon({ className = "h-5 w-5", filled = false }: { className?: string; filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path
        d="M12 2.8l2.75 5.82 6.37.8-4.68 4.4 1.2 6.3L12 17.03l-5.64 3.09 1.2-6.3-4.68-4.4 6.37-.8L12 2.8Z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}
