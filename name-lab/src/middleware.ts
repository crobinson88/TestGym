import { NextResponse, type NextRequest } from "next/server";
import { PASS_COOKIE, configuredPasscode, gateMode, passToken, sameText } from "@/lib/passcode";

export async function middleware(req: NextRequest) {
  if (gateMode() === "open") return NextResponse.next();
  const isApi = req.nextUrl.pathname.startsWith("/api/");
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
