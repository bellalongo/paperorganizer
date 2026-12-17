import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in · Paper Organizer" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-5 py-16">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-semibold tracking-tight">Paper Organizer</h1>
          <p className="mt-1 text-sm text-zinc-500">Your daily astro-ph, notes, and annotations.</p>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
