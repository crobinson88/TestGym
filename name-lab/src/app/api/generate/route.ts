import { friendlyError } from "@/lib/anthropic";
import { generateNames, type Style } from "@/lib/generate";
import { body, fail, ok, strings } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: Request) {
  const b = await body<Record<string, unknown>>(req);
  if (!b) return fail("Send JSON");
  const style = (["invented", "compounds", "both"] as Style[]).includes(b.style as Style) ? (b.style as Style) : "both";
  try {
    const out = await generateNames({
      themes: strings(b.themes),
      words: strings(b.words),
      suffixes: strings(b.suffixes),
      style,
      exclude: strings(b.exclude),
      allowResearched: b.allowResearched === true,
    });
    return ok(out);
  } catch (e) {
    return fail(friendlyError(e), 502);
  }
}
