export const PASS_COOKIE = "namelab_pass";
export const PASS_MAX_AGE = 60 * 60 * 24 * 30;

/** The cookie holds a hash of the passcode, so changing APP_PASSCODE signs everyone out. */
export async function passToken(passcode: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`namelab:v1:${passcode}`));
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const configuredPasscode = () => process.env.APP_PASSCODE?.trim() || null;

/** Locally the gate is off unless a passcode is set; on Vercel it is always on. */
export const gateMode = (): "open" | "locked" | "misconfigured" =>
  configuredPasscode() ? "locked" : process.env.VERCEL ? "misconfigured" : "open";

export function safeNext(next: string | null | undefined): string {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/api/") ? next : "/generate";
}
