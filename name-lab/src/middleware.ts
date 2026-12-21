import { NextResponse, type NextRequest } from "next/server";
import { PASS_COOKIE, configuredPasscode, gateMode, passToken, sameText } from "@/lib/passcode";

export async function middleware(req: NextRequest) {
  const mode = gateMode();
  if (mode === "open") return NextResponse.next();
  const isApi = req.nextUrl.pathname.startsWith("/api/");
  if (mode === "misconfigured") {
    const msg = "Name Lab is locked: set APP_PASSCODE in Vercel's environment variables, then redeploy.";
    return isApi ? NextResponse.json({ error: msg }, { status: 503 }) : new NextResponse(msg, { status: 503 });
  }
  const cookie = req.cookies.get(PASS_COOKIE)?.value ?? "";
  if (cookie && sameText(cookie, await passToken(configuredPasscode()!))) return NextResponse.next();
  if (isApi) return NextResponse.json({ error: "Enter the passcode to use Name Lab." }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(req.nextUrl.pathname + req.nextUrl.search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!login|api/login|_next/static|_next/image|favicon.ico|icon|robots.txt).*)"],
};
