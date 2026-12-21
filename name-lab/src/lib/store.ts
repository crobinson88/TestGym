import postgres from "postgres";
import type { DomainCheck, LinkedInManual, Progress, ResearchResult, Usage } from "./types";

export type ResearchDb = {
  id: string;
  batch_id: string;
  name: string;
  key: string;
  status: "queued" | "running" | "done" | "error";
  progress: Progress;
  result: ResearchResult | null;
  error: string | null;
  linkedin_manual: LinkedInManual;
  dismissed: boolean;
  usage: Usage | null;
  created_at: string;
  updated_at: string;
};

export type ResearchPatch = Partial<Pick<ResearchDb, "status" | "progress" | "result" | "error" | "usage" | "linkedin_manual" | "dismissed">>;
export type NameDb = { key: string; name: string; meaning?: string | null; com?: DomainCheck | null; run_id?: string | null };
export type RunDb = { id: string; kind: string; input: unknown; model: string; usage: Usage; note: string };
export type PossibleDb = { key: string; research_id: string; notes: string; saved_at: string };

export interface Store {
  readonly kind: "postgres" | "memory";
  getSetting<T>(key: string, fallback: T): Promise<T>;
  setSetting(key: string, value: unknown): Promise<void>;
  insertRun(run: RunDb): Promise<void>;
  upsertNames(rows: NameDb[]): Promise<void>;
  meanings(keys: string[]): Promise<Record<string, string | null>>;
  researchedKeys(): Promise<Set<string>>;
  insertResearch(rows: ResearchDb[]): Promise<void>;
  getResearch(id: string): Promise<ResearchDb | null>;
  listResearch(): Promise<ResearchDb[]>;
  updateResearch(id: string, patch: ResearchPatch): Promise<void>;
  claimResearch(max: number): Promise<ResearchDb[]>;
  failStale(olderThan: Date, message: string): Promise<void>;
  listPossible(): Promise<PossibleDb[]>;
  upsertPossible(key: string, researchId: string): Promise<void>;
  setPossibleNotes(key: string, notes: string): Promise<boolean>;
  deletePossible(key: string): Promise<boolean>;
}

const now = () => new Date().toISOString();

type Sql = ReturnType<typeof postgres>;
type Raw = Record<string, unknown>;

const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : (v as string));
const json = (v: unknown) => (v === null || v === undefined ? null : JSON.stringify(v));

function researchOut(r: Raw): ResearchDb {
  return { ...(r as unknown as ResearchDb), created_at: iso(r.created_at), updated_at: iso(r.updated_at) };
}

const RESEARCH_JSON = new Set(["progress", "result", "usage"]);
const RESEARCH_COLS = new Set(["status", "progress", "result", "error", "usage", "linkedin_manual", "dismissed"]);

/** Talks to the namelab schema as the namelab_app login (see supabase/role.sql). */
class PgStore implements Store {
  readonly kind = "postgres";
  constructor(private sql: Sql) {}

  private async q(what: string, text: string, params: unknown[] = []): Promise<Raw[]> {
    try {
      return (await this.sql.unsafe(text, params as never[])) as unknown as Raw[];
    } catch (e) {
      throw new Error(`Database error (${what}): ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  async getSetting<T>(key: string, fallback: T): Promise<T> {
    const [row] = await this.q("read setting", "select value from namelab.settings where key = $1", [key]);
    return row ? (row.value as T) : fallback;
  }
  async setSetting(key: string, value: unknown) {
    await this.q(
      "save setting",
      "insert into namelab.settings (key, value) values ($1, $2::text::jsonb) on conflict (key) do update set value = excluded.value",
      [key, json(value)],
    );
  }
  async insertRun(run: RunDb) {
    await this.q(
      "save run",
      "insert into namelab.runs (id, kind, input, model, usage, note) values ($1::uuid, $2, $3::text::jsonb, $4, $5::text::jsonb, $6)",
      [run.id, run.kind, json(run.input), run.model, json(run.usage), run.note],
    );
  }
  async upsertNames(rows: NameDb[]) {
    if (!rows.length) return;
    // Generation sets meaning + run_id, domain checks set com: keep whichever a call leaves out.
    await this.q(
      "save names",
      `insert into namelab.names (key, name, meaning, com, run_id)
       select key, name, meaning, com, run_id from jsonb_populate_recordset(null::namelab.names, $1::text::jsonb)
       on conflict (key) do update set
         meaning = coalesce(excluded.meaning, names.meaning),
         com = coalesce(excluded.com, names.com),
         run_id = coalesce(excluded.run_id, names.run_id)`,
      [json(rows)],
    );
  }
  async meanings(keys: string[]) {
    if (!keys.length) return {};
    const rows = await this.q(
      "read names",
      "select key, meaning from namelab.names where key in (select jsonb_array_elements_text($1::text::jsonb))",
      [json(keys)],
    );
    return Object.fromEntries(rows.map((r) => [r.key as string, (r.meaning as string | null) ?? null]));
  }
  async researchedKeys() {
    const rows = await this.q("read research", "select distinct key from namelab.research where status = 'done'");
    return new Set(rows.map((r) => r.key as string));
  }
  async insertResearch(rows: ResearchDb[]) {
    await this.q(
      "start research",
      "insert into namelab.research select * from jsonb_populate_recordset(null::namelab.research, $1::text::jsonb)",
      [json(rows)],
    );
  }
  async getResearch(id: string) {
    const [row] = await this.q("read research", "select * from namelab.research where id = $1::uuid", [id]);
    return row ? researchOut(row) : null;
  }
  async listResearch() {
    const rows = await this.q("list research", "select * from namelab.research where not dismissed order by created_at desc, name");
    return rows.map(researchOut);
  }
  async updateResearch(id: string, patch: ResearchPatch) {
    const sets: string[] = [];
    const params: unknown[] = [id];
    for (const [col, v] of Object.entries(patch)) {
      if (!RESEARCH_COLS.has(col) || v === undefined) continue;
      params.push(RESEARCH_JSON.has(col) ? json(v) : v);
      sets.push(`${col} = $${params.length}${RESEARCH_JSON.has(col) ? "::text::jsonb" : ""}`);
    }
    sets.push("updated_at = now()");
    await this.q("update research", `update namelab.research set ${sets.join(", ")} where id = $1::uuid`, params);
  }
  async claimResearch(max: number) {
    return (await this.q("start queued research", "select * from namelab.claim_research($1::int) order by created_at, name", [max])).map(researchOut);
  }
  async failStale(olderThan: Date, message: string) {
    await this.q(
      "clear stuck research",
      "update namelab.research set status = 'error', error = $2, updated_at = now() where status = 'running' and updated_at < $1::timestamptz",
      [olderThan.toISOString(), message],
    );
  }
  async listPossible() {
    const rows = await this.q("list possible", "select * from namelab.possible order by saved_at desc");
    return rows.map((r) => ({ ...(r as unknown as PossibleDb), saved_at: iso(r.saved_at) }));
  }
  async upsertPossible(key: string, researchId: string) {
    await this.q(
      "save to list",
      "insert into namelab.possible (key, research_id) values ($1, $2::uuid) on conflict (key) do update set research_id = excluded.research_id",
      [key, researchId],
    );
  }
  async setPossibleNotes(key: string, notes: string) {
    return (await this.q("save notes", "update namelab.possible set notes = $2 where key = $1 returning key", [key, notes])).length > 0;
  }
  async deletePossible(key: string) {
    return (await this.q("remove from list", "delete from namelab.possible where key = $1 returning key", [key])).length > 0;
  }
}

export class MemoryStore implements Store {
  readonly kind = "memory";
  private settings = new Map<string, unknown>();
  private runs: RunDb[] = [];
  private names = new Map<string, NameDb>();
  private research = new Map<string, ResearchDb>();
  private possible = new Map<string, PossibleDb>();
  private clone = <T>(v: T): T => (v === undefined ? v : structuredClone(v));

  async getSetting<T>(key: string, fallback: T) {
    return this.settings.has(key) ? (this.clone(this.settings.get(key)) as T) : fallback;
  }
  async setSetting(key: string, value: unknown) {
    this.settings.set(key, this.clone(value));
  }
  async insertRun(run: RunDb) {
    this.runs.push(this.clone(run));
  }
  async upsertNames(rows: NameDb[]) {
    for (const r of rows) this.names.set(r.key, { ...this.names.get(r.key), ...this.clone(r) });
  }
  async meanings(keys: string[]) {
    return Object.fromEntries(keys.filter((k) => this.names.has(k)).map((k) => [k, this.names.get(k)!.meaning ?? null]));
  }
  async researchedKeys() {
    return new Set([...this.research.values()].filter((r) => r.status === "done").map((r) => r.key));
  }
  async insertResearch(rows: ResearchDb[]) {
    for (const r of rows) this.research.set(r.id, this.clone(r));
  }
  async getResearch(id: string) {
    return this.clone(this.research.get(id) ?? null);
  }
  async listResearch() {
    return this.clone(
      [...this.research.values()]
        .filter((r) => !r.dismissed)
        .sort((a, b) => b.created_at.localeCompare(a.created_at) || a.name.localeCompare(b.name)),
    );
  }
  async updateResearch(id: string, patch: ResearchPatch) {
    const r = this.research.get(id);
    if (r) this.research.set(id, { ...r, ...this.clone(patch), updated_at: now() });
  }
  async claimResearch(max: number) {
    const all = [...this.research.values()];
    const free = Math.max(max - all.filter((r) => r.status === "running").length, 0);
    const picked = all
      .filter((r) => r.status === "queued")
      .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.name.localeCompare(b.name))
      .slice(0, free);
    for (const r of picked) Object.assign(r, { status: "running", updated_at: now() });
    return this.clone(picked);
  }
  async failStale(olderThan: Date, message: string) {
    for (const r of this.research.values())
      if (r.status === "running" && r.updated_at < olderThan.toISOString()) Object.assign(r, { status: "error", error: message, updated_at: now() });
  }
  async listPossible() {
    return this.clone([...this.possible.values()].sort((a, b) => b.saved_at.localeCompare(a.saved_at)));
  }
  async upsertPossible(key: string, researchId: string) {
    const prev = this.possible.get(key);
    this.possible.set(key, { key, research_id: researchId, notes: prev?.notes ?? "", saved_at: prev?.saved_at ?? now() });
  }
  async setPossibleNotes(key: string, notes: string) {
    const p = this.possible.get(key);
    if (!p) return false;
    p.notes = notes;
    return true;
  }
  async deletePossible(key: string) {
    return this.possible.delete(key);
  }
}

const g = globalThis as unknown as { __namelabStore?: Store };

export function store(): Store {
  if (g.__namelabStore) return g.__namelabStore;
  const url = process.env.NAMELAB_DATABASE_URL?.trim();
  if (url) {
    g.__namelabStore = pgStore(url);
  } else {
    if (process.env.VERCEL) throw new Error("NAMELAB_DATABASE_URL must be set on Vercel.");
    g.__namelabStore = new MemoryStore();
  }
  return g.__namelabStore;
}

export function pgStore(url: string): Store & { end(): Promise<void> } {
  const local = ["localhost", "127.0.0.1"].includes(new URL(url).hostname);
  const sql = postgres(url, {
    // Supabase's pooler (port 6543) runs in transaction mode: no named prepared statements, no pipelining.
    prepare: false,
    max_pipeline: 1,
    max: 5,
    idle_timeout: 20,
    connect_timeout: 10,
    query_timeout: 30,
    ssl: local ? false : "require",
  });
  return Object.assign(new PgStore(sql), { end: () => sql.end() });
}
