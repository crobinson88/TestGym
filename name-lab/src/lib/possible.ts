import { db } from "./db";
import type { PossibleItem } from "./export";
import { getRow } from "./jobs";

type Row = { key: string; research_id: string; notes: string; saved_at: string; meaning: string | null };

export function listPossible(): PossibleItem[] {
  const rows = db()
    .prepare(
      `select p.*, n.meaning from possible p left join names n on n.key = p.key order by p.saved_at desc`,
    )
    .all() as Row[];
  return rows.flatMap((r) => {
    const research = getRow(r.research_id);
    if (!research?.result) return [];
    return [{ key: r.key, researchId: r.research_id, notes: r.notes, savedAt: r.saved_at, meaning: r.meaning, result: research.result }];
  });
}

export function savePossible(researchId: string): string | null {
  const row = getRow(researchId);
  if (!row?.result) return null;
  const key = row.name.toLowerCase();
  db()
    .prepare(
      `insert into possible(key,research_id,saved_at) values(?,?,?)
       on conflict(key) do update set research_id=excluded.research_id`,
    )
    .run(key, researchId, new Date().toISOString());
  return key;
}

export const setNotes = (key: string, notes: string) =>
  db().prepare("update possible set notes=? where key=?").run(notes, key).changes > 0;

export const removePossible = (key: string) => db().prepare("delete from possible where key=?").run(key).changes > 0;
