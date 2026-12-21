import { body, fail, ok, strings } from "@/lib/http";
import { listRows, pump, startResearch } from "@/lib/jobs";
import { loadSettings } from "@/lib/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Research started by a request runs after it responds, within this limit (the Hobby plan's maximum).
export const maxDuration = 300;

export async function GET() {
  await pump();
  return ok({ rows: await listRows() });
}

export async function POST(req: Request) {
  const names = [...new Set(strings((await body<{ names: unknown }>(req))?.names))];
  if (!names.length) return fail("Tick at least one name");
  const max = (await loadSettings()).maxNamesPerRun;
  if (names.length > max) return fail(`Research is capped at ${max} names per run. Untick ${names.length - max}.`);
  const { batchId } = await startResearch(names);
  return ok({ batchId, rows: await listRows() });
}
