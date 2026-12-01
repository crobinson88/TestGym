// Client side of receipt scanning: downscale the photo, POST it to the OCR
// endpoint, and hand back the parsed line items.

import { downscaleImage } from "@/lib/image";

export interface ScannedItem {
  name: string;
  amount: number;
}

export interface ScannedReceipt {
  merchant: string | null;
  items: ScannedItem[];
  tax: number | null;
  tip: number | null;
  total: number | null;
}

// Long edge for the upload; see downscaleImage.
const MAX_EDGE = 1600;

export async function scanReceipt(file: File, token: string): Promise<ScannedReceipt> {
  const { data, mediaType } = await downscaleImage(file, MAX_EDGE);

  const res = await fetch("/api/receipt-scan", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ imageBase64: data, mediaType }),
  });

  const text = await res.text();
  let parsed: (Partial<ScannedReceipt> & { error?: string }) | null;
  try {
    parsed = JSON.parse(text) as Partial<ScannedReceipt> & { error?: string };
  } catch {
    parsed = null;
  }

  if (!res.ok || !parsed) {
    const detail = parsed?.error ?? text.trim().slice(0, 140);
    throw new Error(detail ? `Scan failed (${res.status}): ${detail}` : `Scan failed (${res.status})`);
  }

  return {
    merchant: parsed.merchant ?? null,
    items: parsed.items ?? [],
    tax: parsed.tax ?? null,
    tip: parsed.tip ?? null,
    total: parsed.total ?? null,
  };
}
