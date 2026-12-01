// Client side of AI food estimation: downscale the photo, POST it to the
// vision endpoint, and hand back the estimated macros to prefill an entry.

import { downscaleImage } from "@/lib/image";

export interface FoodEstimate {
  name: string;
  calories: number;
  protein: number;
  confidence: number;
  error: string | null;
}

// Long edge for the upload; see downscaleImage.
const MAX_EDGE = 1280;

// Parse a receipt-scan food response into a FoodEstimate, or throw with detail.
function parseEstimate(res: Response, text: string): FoodEstimate {
  let parsed: (Partial<FoodEstimate> & { error?: string }) | null;
  try {
    parsed = JSON.parse(text) as Partial<FoodEstimate> & { error?: string };
  } catch {
    parsed = null;
  }

  if (!res.ok || !parsed) {
    const detail = parsed?.error ?? text.trim().slice(0, 140);
    throw new Error(
      detail ? `Estimate failed (${res.status}): ${detail}` : `Estimate failed (${res.status})`,
    );
  }

  return {
    name: parsed.name ?? "",
    calories: parsed.calories ?? 0,
    protein: parsed.protein ?? 0,
    confidence: parsed.confidence ?? 0,
    error: parsed.error ?? null,
  };
}

// Estimate macros from a typed food description (no photo). Shares the
// receipt-scan function (kind:"food-text") like the photo path.
export async function estimateFoodText(description: string, token: string): Promise<FoodEstimate> {
  const res = await fetch("/api/receipt-scan", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ kind: "food-text", text: description.trim() }),
  });
  return parseEstimate(res, await res.text());
}

export async function estimateFoodPhoto(
  file: File,
  token: string,
  note?: string,
): Promise<FoodEstimate> {
  const { data, mediaType } = await downscaleImage(file, MAX_EDGE);

  // Shares the receipt-scan function (kind:"food") to stay within Vercel's
  // Serverless-Function budget — see api/receipt-scan.ts.
  const res = await fetch("/api/receipt-scan", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ imageBase64: data, mediaType, kind: "food", note: note?.trim() || undefined }),
  });

  return parseEstimate(res, await res.text());
}
