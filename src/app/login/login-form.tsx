"use client";

import { useActionState, useState } from "react";
import { signIn, signUp } from "./actions";

const input =
  "w-full rounded-full border border-line bg-surface px-4 py-2 text-sm";

export function LoginForm() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [signInState, signInAction, signingIn] = useActionState(signIn, undefined);
  const [signUpState, signUpAction, signingUp] = useActionState(signUp, undefined);
  const isSignUp = mode === "signup";
  const error = isSignUp ? signUpState?.error : signInState?.error;
  const pending = signingIn || signingUp;

  return (
    <div className="rounded-3xl border border-line bg-surface p-7 shadow-sm">
      <form action={isSignUp ? signUpAction : signInAction} className="space-y-3" key={mode}>
        {isSignUp && <input name="name" placeholder="Name" autoComplete="name" className={input} />}
        <input name="email" type="email" required placeholder="Email" autoComplete="email" className={input} />
        <input
          name="password"
          type="password"
          required
          minLength={8}
          placeholder={isSignUp ? "Password (8+ characters)" : "Password"}
          autoComplete={isSignUp ? "new-password" : "current-password"}
          className={input}
        />
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <button
          disabled={pending}
          className="w-full rounded-full bg-accent-solid py-2 text-sm font-medium text-on-accent hover:opacity-90 disabled:opacity-50"
        >
          {pending ? "One moment…" : isSignUp ? "Create account" : "Sign in"}
        </button>
      </form>
      <p className="mt-4 text-center text-sm text-muted">
        {isSignUp ? "Already have an account?" : "New here?"}{" "}
        <button
          type="button"
          onClick={() => setMode(isSignUp ? "signin" : "signup")}
          className="font-medium text-accent hover:underline"
        >
          {isSignUp ? "Sign in" : "Create an account"}
        </button>
      </p>
    </div>
  );
}
