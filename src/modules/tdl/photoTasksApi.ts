// Network edge of "Tasks from photo". Kept apart from photoTasks.ts so the
// review logic there stays pure and testable.
import { downscaleImage } from "@/lib/image";
import type { RawPhotoTask } from "./photoTasks";

// Handwriting needs more pixels than a meal photo to stay legible.
const MAX_EDGE = 2000;

export interface PhotoTasksResult {
  tasks: RawPhotoTask[];
  // Claude's note when the photo held no readable list.
  error: string | null;
}

// Shares the receipt-scan function (kind:"todo-photo") — api/ is at Vercel's
// Hobby-plan 12-function cap. Nothing is persisted server-side; the photo is
// discarded once read.
export async function readTodoPhoto(
  file: File,
  token: string,
  opts: { categories: { key: string; label: string }[]; today: string; note?: string },
): Promise<PhotoTasksResult> {
  const { data, mediaType } = await downscaleImage(file, MAX_EDGE);
  const res = await fetch("/api/receipt-scan", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      kind: "todo-photo",
      imageBase64: data,
      mediaType,
      categories: opts.categories,
      today: opts.today,
      note: opts.note?.trim() || undefined,
    }),
  });
  const text = await res.text();
  let parsed: (Partial<PhotoTasksResult> & { error?: string | null }) | null;
  try {
    parsed = JSON.parse(text) as Partial<PhotoTasksResult>;
  } catch {
    parsed = null;
  }
  if (!res.ok || !parsed) {
    const detail = parsed?.error ?? text.trim().slice(0, 140);
    throw new Error(detail ? `Reading failed (${res.status}): ${detail}` : `Reading failed (${res.status})`);
  }
  return {
    tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
    error: parsed.error ?? null,
  };
}
