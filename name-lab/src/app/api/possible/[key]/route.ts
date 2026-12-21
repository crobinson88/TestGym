import { body, fail, ok } from "@/lib/http";
import { removePossible, setNotes } from "@/lib/possible";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ key: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const notes = (await body<{ notes?: unknown }>(req))?.notes;
  if (typeof notes !== "string") return fail("Missing notes");
  return (await setNotes((await params).key, notes.slice(0, 5000))) ? ok({ ok: true }) : fail("Not found", 404);
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return (await removePossible((await params).key)) ? ok({ ok: true }) : fail("Not found", 404);
}
