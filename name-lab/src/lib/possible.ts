import type { PossibleItem } from "./export";
import { store } from "./store";

export async function listPossible(): Promise<PossibleItem[]> {
  const s = store();
  const rows = await s.listPossible();
  const [research, meanings] = await Promise.all([Promise.all(rows.map((r) => s.getResearch(r.research_id))), s.meanings(rows.map((r) => r.key))]);
  return rows.flatMap((r, i) => {
    const row = research[i];
    if (!row?.result) return [];
    const result = { ...row.result, linkedin: { ...row.result.linkedin, manual: row.linkedin_manual } };
    return [{ key: r.key, researchId: r.research_id, notes: r.notes, savedAt: r.saved_at, meaning: meanings[r.key] ?? null, result }];
  });
}

export async function savePossible(researchId: string): Promise<string | null> {
  const row = await store().getResearch(researchId);
  if (!row?.result) return null;
  const key = row.name.toLowerCase();
  await store().upsertPossible(key, researchId);
  return key;
}

export const setNotes = (key: string, notes: string) => store().setPossibleNotes(key, notes);

export const removePossible = (key: string) => store().deletePossible(key);
