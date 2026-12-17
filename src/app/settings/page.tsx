import { Suspense } from "react";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { AppearanceSync } from "../appearance";
import { signOut } from "../login/actions";
import { SettingsForm } from "./settings-form";

export const metadata = { title: "Settings · Paper Organizer" };

export default function SettingsPage() {
  return (
    <main className="mx-auto w-full max-w-2xl space-y-6 px-5 py-10">
      <header>
        <Link href="/" className="text-sm text-muted hover:text-fg">
          ← Feed
        </Link>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Settings</h1>
      </header>
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <Settings />
      </Suspense>
    </main>
  );
}

async function Settings() {
  const user = await requireUser();
  const settings = await getSettings(user.id);
  return (
    <>
      <AppearanceSync settings={settings} />
      <SettingsForm initial={settings} />
      <section className="space-y-2 rounded-xl border border-line bg-surface p-5">
        <h2 className="font-semibold">Account</h2>
        <p className="text-sm text-muted">
          Signed in as <span className="text-fg">{user.name || user.email}</span>
          {user.name && <> ({user.email})</>}
        </p>
        <form action={signOut}>
          <button className="rounded-full border border-line px-4 py-1.5 text-sm hover:bg-chip">Sign out</button>
        </form>
      </section>
    </>
  );
}
