import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";

export async function getUser() {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user ?? null;
}

/** The signed-in user, or redirect to /login. Use in every page and server action that touches personal data. */
export async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}
