import { body, fail, ok } from "@/lib/http";
import { dismiss, getRow, setLinkedIn } from "@/lib/jobs";
import type { LinkedInManual } from "@/lib/types";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const row = getRow((await params).id);
  return row ? ok({ row }) : fail("Not found", 404);
}

export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  const b = await body<{ linkedin?: LinkedInManual; dismissed?: boolean }>(req);
  if (!getRow(id)) return fail("Not found", 404);
  if (b?.linkedin && ["free", "taken", "not_checked"].includes(b.linkedin)) setLinkedIn(id, b.linkedin);
  if (b?.dismissed) dismiss(id);
  return ok({ row: getRow(id) });
}
