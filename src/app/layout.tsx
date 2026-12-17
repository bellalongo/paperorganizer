import type { Metadata } from "next";
import { Lato, Space_Mono, VT323 } from "next/font/google";
import "katex/dist/katex.min.css";
import "./globals.css";
import { paletteCss } from "@/lib/palettes";
import { THEMES } from "@/db/schema";
import { Starfield } from "./starfield";

const lato = Lato({
  variable: "--font-lato",
  subsets: ["latin", "latin-ext"],
  weight: ["300", "400", "700", "900"],
  style: ["normal", "italic"],
});

// Retro terminal accents: Space Mono for buttons and labels, VT323 (pixel) for headings. Lato for reading.
const spaceMono = Space_Mono({
  variable: "--font-space-mono",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "700"],
});

const vt323 = VT323({
  variable: "--font-vt323",
  subsets: ["latin", "latin-ext"],
  weight: "400",
});

const APPEARANCE_SCRIPT = `try{var a=JSON.parse(localStorage.getItem("appearance")||"{}"),d=document.documentElement;if(a.mode)d.dataset.mode=a.mode;if(${JSON.stringify(THEMES)}.indexOf(a.theme)>=0)d.dataset.theme=a.theme;if(a.palette)d.dataset.palette=a.palette}catch(e){}`;

export const metadata: Metadata = {
  title: "Paper Organizer",
  description: "Daily arXiv papers, notes, and authors",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-mode="system"
      data-theme="twilight"
      data-palette="classic"
      // The script below may change data-mode/data-theme before React hydrates.
      suppressHydrationWarning
      className={`${lato.variable} ${spaceMono.variable} ${vt323.variable} h-full antialiased`}
    >
      <head>
        {/* Apply your saved appearance before first paint (no light/dark flash). Settings page keeps it in sync. */}
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_SCRIPT }} />
        <style dangerouslySetInnerHTML={{ __html: paletteCss() }} />
      </head>
      <body className="relative isolate flex min-h-full flex-col">
        <Starfield />
        {children}
      </body>
    </html>
  );
}
