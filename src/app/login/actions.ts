"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { APIError } from "better-auth/api";
import { auth } from "@/lib/auth";

export type AuthState = { error?: string } | undefined;

export async function signIn(_: AuthState, formData: FormData): Promise<AuthState> {
  try {
    await auth.api.signInEmail({
      body: { email: String(formData.get("email")), password: String(formData.get("password")) },
      headers: await headers(),
    });
  } catch (e) {
    return { error: e instanceof APIError ? e.message : "Couldn't sign in. Try again." };
  }
  redirect("/");
}

export async function signUp(_: AuthState, formData: FormData): Promise<AuthState> {
  try {
    await auth.api.signUpEmail({
      body: {
        name: String(formData.get("name") ?? "").trim() || String(formData.get("email")).split("@")[0],
        email: String(formData.get("email")),
        password: String(formData.get("password")),
      },
      headers: await headers(),
    });
  } catch (e) {
    return { error: e instanceof APIError ? e.message : "Couldn't create the account. Try again." };
  }
  redirect("/");
}

export async function signOut() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/login");
}
