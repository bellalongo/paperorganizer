import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/db";
import * as schema from "@/db/schema";

/**
 * Who may create an account. ALLOWED_SIGNUPS is a comma-separated list of emails and/or domains:
 * "ana@uni.edu" (that address), "@uni.edu" (that domain and its subdomains, e.g. astro.uni.edu),
 * ".edu" (any domain ending in .edu). Unset: anyone can sign up.
 */
function signupAllowed(email: string) {
  const list = (process.env.ALLOWED_SIGNUPS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (!list.length) return true;
  const e = email.trim().toLowerCase();
  const domain = e.split("@")[1] ?? "";
  return list.some((rule) => {
    if (rule.startsWith(".")) return domain.endsWith(rule);
    if (rule.startsWith("@")) return domain === rule.slice(1) || domain.endsWith(`.${rule.slice(1)}`);
    return e === rule;
  });
}

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "sqlite", schema }),
  user: {
    validateUserInfo: ({ user, source }) => {
      if (source.action === "create-user" && !signupAllowed(String(user.email ?? ""))) {
        return { error: "signup_not_allowed", errorDescription: "Sign-ups are invite-only. Ask the owner to add your email." };
      }
    },
  },
  emailAndPassword: { enabled: true, minPasswordLength: 8 },
  telemetry: { enabled: false },
  plugins: [nextCookies()], // keep last
});
