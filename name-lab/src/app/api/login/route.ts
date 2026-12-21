import { NextResponse } from "next/server";
import { body } from "@/lib/http";
import { PASS_COOKIE, PASS_MAX_AGE, configuredPasscode, passToken, sameText } from "@/lib/passcode";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const expected = configuredPasscode();
  if (!expected) return NextResponse.json({ ok: true });
  const given = (await body<{ passcode?: unknown }>(req))?.passcode;
  if (typeof given !== "string" || !sameText(given.trim(), expected)) {
    await new Promise((r) => setTimeout(r, 800));
    return NextResponse.json({ error: "That passcode isn't right." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(PASS_COOKIE, await passToken(expected), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: PASS_MAX_AGE,
  });
  return res;
}
