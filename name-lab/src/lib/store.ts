import { createClient, type SupabaseClient } from "@supabase/supabase-js";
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
  readonly kind: "supabase" | "memory";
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

function check<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`Database error (${what}): ${res.error.message}`);
  return res.data;
}

class SupabaseStore implements Store {
  readonly kind = "supabase";
  constructor(private sb: SupabaseClient) {}

  async getSetting<T>(key: string, fallback: T): Promise<T> {
    const data = check(await this.sb.from("settings").select("value").eq("key", key).maybeSingle(), "read setting");
    return data ? (data.value as T) : fallback;
  }
  async setSetting(key: string, value: unknown) {
    check(await this.sb.from("settings").upsert({ key, value }), "save setting");
  }
  async insertRun(run: RunDb) {
    check(await this.sb.from("runs").insert(run), "save run");
  }
  async upsertNames(rows: NameDb[]) {
    if (rows.length) check(await this.sb.from("names").upsert(rows, { onConflict: "key" }), "save names");
  }
  async meanings(keys: string[]) {
    if (!keys.length) return {};
    const data = check(await this.sb.from("names").select("key, meaning").in("key", keys), "read names");
    return Object.fromEntries((data ?? []).map((r) => [r.key as string, (r.meaning as string | null) ?? null]));
  }
  async researchedKeys() {
    const data = check(await this.sb.from("research").select("key").eq("status", "done"), "read research");
    return new Set((data ?? []).map((r) => r.key as string));
  }
  async insertResearch(rows: ResearchDb[]) {
    check(await this.sb.from("research").insert(rows), "start research");
  }
  async getResearch(id: string) {
    return check(await this.sb.from("research").select("*").eq("id", id).maybeSingle(), "read research") as ResearchDb | null;
  }
  async listResearch() {
    const data = check(
      await this.sb.from("research").select("*").eq("dismissed", false).order("created_at", { ascending: false }).order("name"),
      "list research",
    );
    return (data ?? []) as ResearchDb[];
  }
  async updateResearch(id: string, patch: ResearchPatch) {
    check(await this.sb.from("research").update({ ...patch, updated_at: now() }).eq("id", id), "update research");
  }
  async claimResearch(max: number) {
    return (check(await this.sb.rpc("claim_research", { p_max: max }), "start queued research") ?? []) as ResearchDb[];
  }
  async failStale(olderThan: Date, message: string) {
    check(
      await this.sb
        .from("research")
        .update({ status: "error", error: message, updated_at: now() })
        .eq("status", "running")
        .lt("updated_at", olderThan.toISOString()),
      "clear stuck research",
    );
  }
  async listPossible() {
    const data = check(await this.sb.from("possible").select("*").order("saved_at", { ascending: false }), "list possible");
    return (data ?? []) as PossibleDb[];
  }
  async upsertPossible(key: string, researchId: string) {
    check(await this.sb.from("possible").upsert({ key, research_id: researchId }, { onConflict: "key" }), "save to list");
  }
  async setPossibleNotes(key: string, notes: string) {
    const data = check(await this.sb.from("possible").update({ notes }).eq("key", key).select("key"), "save notes");
    return (data ?? []).length > 0;
  }
  async deletePossible(key: string) {
    const data = check(await this.sb.from("possible").delete().eq("key", key).select("key"), "remove from list");
    return (data ?? []).length > 0;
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
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (url && key) {
    g.__namelabStore = new SupabaseStore(createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }));
  } else {
    if (process.env.VERCEL) throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY must be set on Vercel.");
    g.__namelabStore = new MemoryStore();
  }
  return g.__namelabStore;
}
