import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { signupAllowed } from "./signup-rules";

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "sqlite", schema }),
  user: {
    validateUserInfo: ({ user, source }) => {
      if (source.action === "create-user" && !signupAllowed(String(user.email ?? ""))) {
        return { error: "signup_not_allowed", errorDescription: "This email can’t create an account here. Check the note on the sign-in page for who can sign up." };
      }
    },
  },
  emailAndPassword: { enabled: true, minPasswordLength: 8 },
  telemetry: { enabled: false },
  plugins: [nextCookies()], // keep last
});
