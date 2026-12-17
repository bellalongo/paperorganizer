import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { paletteCss } from "@/lib/palettes";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const APPEARANCE_SCRIPT = `try{var a=JSON.parse(localStorage.getItem("appearance")||"{}"),d=document.documentElement;if(a.mode)d.dataset.mode=a.mode;if(a.theme)d.dataset.theme=a.theme;if(a.palette)d.dataset.palette=a.palette}catch(e){}`;

export const metadata: Metadata = {
  title: "Paper Organizer",
  description: "Daily arXiv papers, notes, and authors",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-mode="system"
      data-theme="nebula"
      data-palette="classic"
      // The script below may change data-mode/data-theme before React hydrates.
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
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
