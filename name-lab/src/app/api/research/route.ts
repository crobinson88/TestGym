import { body, fail, ok, strings } from "@/lib/http";
import { listRows, startResearch } from "@/lib/jobs";
import { loadSettings } from "@/lib/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  return ok({ rows: listRows() });
}

export async function POST(req: Request) {
  const names = [...new Set(strings((await body<{ names: unknown }>(req))?.names))];
  if (!names.length) return fail("Tick at least one name");
  const max = loadSettings().maxNamesPerRun;
  if (names.length > max) return fail(`Research is capped at ${max} names per run. Untick ${names.length - max}.`);
  return ok(startResearch(names));
}
