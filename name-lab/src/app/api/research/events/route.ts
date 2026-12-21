import { researchEvents } from "@/lib/jobs";
import type { ResearchRow } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(req: Request) {
  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const send = (data: string) => {
        try {
          controller.enqueue(encoder.encode(data));
        } catch {
          cleanup();
        }
      };
      const onUpdate = (row: ResearchRow) => send(`data: ${JSON.stringify(row)}\n\n`);
      const ping = setInterval(() => send(": ping\n\n"), 15_000);
      researchEvents.on("update", onUpdate);
      cleanup = () => {
        clearInterval(ping);
        researchEvents.off("update", onUpdate);
      };
      req.signal.addEventListener("abort", () => {
        cleanup();
        try {
          controller.close();
        } catch {}
      });
      send(": connected\n\n");
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" },
  });
}
