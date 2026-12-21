import { body, fail, ok } from "@/lib/http";
import { listPossible, savePossible } from "@/lib/possible";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return ok({ items: await listPossible() });
}

export async function POST(req: Request) {
  const id = (await body<{ researchId?: string }>(req))?.researchId;
  if (!id) return fail("Missing researchId");
  const key = await savePossible(id);
  return key ? ok({ key }) : fail("Only finished research can be saved", 409);
}
