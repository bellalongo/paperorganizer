"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

// The page this tab was on before the current one (within the app), e.g. "/" for the feed.
let previousPath: string | null = null;

/** Put once in the root layout: remembers the previous page as you move around the app. */
export function NavTracker() {
  const pathname = usePathname();
  const current = useRef<string | null>(null);
  useEffect(() => {
    if (current.current !== null && current.current !== pathname) previousPath = current.current;
    current.current = pathname;
  }, [pathname]);
  return null;
}

/**
 * "← Feed": when you came from the feed, goes back like the browser's Back button, so the feed
 * reappears at once, scrolled where you were, with the same range and tab. Otherwise opens it.
 */
export function BackLink({ href = "/", className, children }: { href?: string; className?: string; children: React.ReactNode }) {
  const router = useRouter();
  return (
    <Link
      href={href}
      className={className}
      onClick={(e) => {
        if (previousPath !== href || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        router.back();
      }}
    >
      {children}
    </Link>
  );
}
