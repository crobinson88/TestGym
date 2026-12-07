import { v4 as uuid } from "uuid";
import { supabase } from "@/lib/supabase";

// Receipt photos share the private bucket with trade and to-do images, kept
// under an expenses/ prefix. The row stores object paths only; uploading needs
// a connection, while the expense itself saves offline-first.
const BUCKET = "share-images";

export async function uploadReceipt(file: File): Promise<string> {
  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `expenses/${uuid()}.${ext}`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type || undefined, upsert: false });
  if (error) throw error;
  return path;
}

export async function receiptUrlMap(paths: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(paths)];
  if (unique.length === 0) return {};
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(unique, 3600);
  if (error || !data) return {};
  const map: Record<string, string> = {};
  for (const d of data) {
    if (d.path && d.signedUrl) map[d.path] = d.signedUrl;
  }
  return map;
}

export async function removeReceipts(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  await supabase.storage.from(BUCKET).remove(paths);
}

export function isPdf(path: string): boolean {
  return path.toLowerCase().endsWith(".pdf");
}
