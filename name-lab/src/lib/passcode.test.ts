import { afterEach, describe, expect, it, vi } from "vitest";
import { gateMode, passToken, safeNext, sameText } from "./passcode";

afterEach(() => vi.unstubAllEnvs());

describe("passcode", () => {
  it("hashes the passcode into a stable, URL-safe token", async () => {
    const a = await passToken("spring-lake-42");
    expect(a).toBe(await passToken("spring-lake-42"));
    expect(a).not.toBe(await passToken("spring-lake-43"));
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a).not.toContain("spring");
  });

  it("compares text exactly", () => {
    expect(sameText("abc", "abc")).toBe(true);
    expect(sameText("abc", "abd")).toBe(false);
    expect(sameText("abc", "abcd")).toBe(false);
  });

  it("only sends people back to pages on this site", () => {
    expect(safeNext("/possible")).toBe("/possible");
    expect(safeNext("//evil.example")).toBe("/generate");
    expect(safeNext("https://evil.example")).toBe("/generate");
    expect(safeNext("/api/research")).toBe("/generate");
    expect(safeNext(null)).toBe("/generate");
  });

  it("is open without a passcode, locally and on Vercel, and locked with one", () => {
    vi.stubEnv("APP_PASSCODE", "");
    vi.stubEnv("VERCEL", "1");
    expect(gateMode()).toBe("open");
    vi.stubEnv("APP_PASSCODE", "  ");
    expect(gateMode()).toBe("open");
    vi.stubEnv("APP_PASSCODE", "x");
    expect(gateMode()).toBe("locked");
  });
});
