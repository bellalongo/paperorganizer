import type { Metadata } from "next";
import { Fredoka, Geist_Mono, Nunito } from "next/font/google";
import "katex/dist/katex.min.css";
import "./globals.css";
import { paletteCss } from "@/lib/palettes";
import { THEMES } from "@/db/schema";

// Rounded, friendly type: Nunito for reading, Fredoka for headings.
const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin", "latin-ext"],
});

const fredoka = Fredoka({
  variable: "--font-fredoka",
  subsets: ["latin", "latin-ext"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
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
      className={`${nunito.variable} ${fredoka.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        {/* Apply your saved appearance before first paint (no light/dark flash). Settings page keeps it in sync. */}
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_SCRIPT }} />
        <style dangerouslySetInnerHTML={{ __html: paletteCss() }} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
