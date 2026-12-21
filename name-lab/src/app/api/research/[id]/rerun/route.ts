import { fail, ok } from "@/lib/http";
import { rerun } from "@/lib/jobs";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const row = await rerun((await params).id);
  return row ? ok({ row }) : fail("Not found", 404);
}
