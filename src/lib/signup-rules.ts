/**
 * Who may create an account. ALLOWED_SIGNUPS is a comma-separated list of emails and/or domains:
 * "ana@uni.edu" (that address), "@uni.edu" (that domain and its subdomains, e.g. astro.uni.edu),
 * ".edu" (any domain ending in .edu). Unset: anyone can sign up.
 */
/**
 * Forgive common ways of writing a rule: quotes, "edu", "*.edu", "@*.edu", "*@uni.edu" all work.
 */
function normalize(raw: string) {
  let r = raw.trim().toLowerCase().replace(/^["']+|["']+$/g, "").trim();
  if (!r) return "";
  r = r.replace(/^\*@/, "@").replace(/^@?\*\./, ".");
  if (!r.includes("@") && !r.startsWith(".")) r = r.includes(".") ? `@${r}` : `.${r}`; // "uni.edu" → "@uni.edu", "edu" → ".edu"
  return r;
}

function rules() {
  return (process.env.ALLOWED_SIGNUPS ?? "")
    .split(",")
    .map((s) => normalize(s))
    .filter(Boolean);
}

export function signupAllowed(email: string) {
  const list = rules();
  if (!list.length) return true;
  const e = email.trim().toLowerCase();
  const domain = e.split("@")[1] ?? "";
  return list.some((rule) => {
    if (rule.startsWith(".")) return domain.endsWith(rule);
    if (rule.startsWith("@")) return domain === rule.slice(1) || domain.endsWith(`.${rule.slice(1)}`);
    return e === rule;
  });
}

/** A line for the login page saying who can sign up, or null if anyone can. */
export function signupNote(): string | null {
  const list = rules();
  if (!list.length) return null;
  const domains = list.filter((r) => r.startsWith(".") || r.startsWith("@"));
  if (domains.length === 0) return "Sign-ups are invite-only.";
  const names = domains.map((d) => (d === ".edu" ? "a university (.edu)" : d.startsWith(".") ? `a ${d}` : `an ${d}`));
  const joined = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} or ${names.at(-1)}`;
  return `You need ${joined} email address to create an account.`;
}
