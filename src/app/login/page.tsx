import type { Metadata } from "next";
import { signupNote } from "@/lib/signup-rules";
import { DefaultAppearance } from "../appearance";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in · Winnow" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-5 py-16">
      <DefaultAppearance />
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- the site icon (ringed planet) */}
          <img src="/icon.svg" alt="" width={64} height={64} className="mx-auto mb-3 h-16 w-16 rounded-2xl shadow-[3px_3px_0_0_var(--ink)]" />
          <h1 className="text-5xl">Winnow</h1>
          <p className="mt-1 text-sm text-muted">Your daily astro-ph, notes, and annotations.</p>
        </div>
        <LoginForm note={signupNote()} />
      </div>
    </main>
  );
}
