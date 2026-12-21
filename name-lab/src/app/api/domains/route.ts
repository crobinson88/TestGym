import { checkDomains } from "@/lib/domains";
import { body, fail, ok, strings } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const names = strings((await body<{ names: unknown }>(req))?.names).slice(0, 20);
  if (!names.length) return fail("No names");
  return ok({ results: await checkDomains(names) });
}
