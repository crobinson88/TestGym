import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { MemoryStore, pgStore, type ResearchDb, type Store } from "./store";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const row = (n: number, name: string, status: ResearchDb["status"] = "queued", at = "2026-12-01T00:00:00.000Z"): ResearchDb => ({
  id: id(n),
  batch_id: id(99),
  name,
  key: name.toLowerCase(),
  status,
  progress: { com: "pending", companies: "pending", linkedin: "pending", trademark: "pending" },
  result: null,
  error: null,
  linkedin_manual: "not_checked",
  dismissed: false,
  usage: null,
  created_at: at,
  updated_at: at,
});

// Set NAMELAB_TEST_DATABASE_URL to a throwaway database with supabase/schema.sql applied to run these against Postgres too.
const pgUrl = process.env.NAMELAB_TEST_DATABASE_URL;
const pg = pgUrl ? pgStore(pgUrl) : null;
afterAll(() => pg?.end());

const stores: [string, () => Store][] = [["memory", () => new MemoryStore()]];
if (pg) stores.push(["postgres", () => pg]);

describe.each(stores)("%s store", (_kind, make) => {
  let s: Store;
  beforeEach(async () => {
    s = make();
    if (s === pg) {
      const { default: postgres } = await import("postgres");
      const sql = postgres(pgUrl!, { prepare: false });
      for (const t of ["possible", "research", "names", "runs", "settings"]) await sql.unsafe(`delete from namelab.${t}`);
      await sql.end();
    }
  });

  it("never runs more than the limit at once, oldest first", async () => {
    await s.insertResearch([row(1, "Running", "running"), row(2, "Bravo"), row(3, "Alpha"), row(4, "Late", "queued", "2026-12-02T00:00:00.000Z")]);
    expect((await s.claimResearch(3)).map((r) => r.name)).toEqual(["Alpha", "Bravo"]);
    expect(await s.claimResearch(3)).toEqual([]);
    await s.updateResearch(id(3), { status: "done" });
    expect((await s.claimResearch(3)).map((r) => r.name)).toEqual(["Late"]);
  });

  it("marks long-silent running jobs as errors", async () => {
    await s.insertResearch([row(1, "Old", "running", "2026-12-01T00:00:00.000Z"), row(2, "New", "running", "2999-01-01T00:00:00.000Z")]);
    await s.failStale(new Date("2026-12-10T00:00:00.000Z"), "Stopped");
    expect(await s.getResearch(id(1))).toMatchObject({ status: "error", error: "Stopped" });
    expect((await s.getResearch(id(2)))?.status).toBe("running");
  });

  it("round-trips research rows, including JSON and nulls", async () => {
    await s.insertResearch([row(1, "Alpha")]);
    const progress = { com: "done", companies: "running", linkedin: "pending", trademark: "pending" } as const;
    await s.updateResearch(id(1), { progress, usage: { inputTokens: 5, outputTokens: 2, webSearches: 1, webFetches: 0, costUsd: 0.01 }, error: "x" });
    await s.updateResearch(id(1), { error: null, linkedin_manual: "taken" });
    const r = await s.getResearch(id(1));
    expect(r).toMatchObject({ name: "Alpha", progress, error: null, linkedin_manual: "taken", result: null, usage: { costUsd: 0.01 } });
    expect(r?.created_at).toMatch(/^2026-12-01T00:00:00\.000Z$/);
    expect(await s.researchedKeys()).toEqual(new Set());
    await s.updateResearch(id(1), { status: "done", dismissed: true });
    expect(await s.researchedKeys()).toEqual(new Set(["alpha"]));
    expect(await s.listResearch()).toEqual([]);
  });

  it("keeps meanings and .com results from separate saves", async () => {
    await s.upsertNames([{ key: "alpha", name: "Alpha", meaning: "First", run_id: id(7) }]);
    await s.upsertNames([{ key: "alpha", name: "Alpha", com: { status: "free" } as never }]);
    expect(await s.meanings(["alpha", "missing"])).toEqual({ alpha: "First" });
  });

  it("stores settings and runs", async () => {
    expect(await s.getSetting("rules", { a: 1 })).toEqual({ a: 1 });
    await s.setSetting("rules", { a: 2, list: ["x"] });
    await s.setSetting("rules", { a: 3 });
    expect(await s.getSetting("rules", null)).toEqual({ a: 3 });
    await s.insertRun({ id: id(5), kind: "generate", input: { themes: [] }, model: "m", usage: { inputTokens: 1, outputTokens: 1, webSearches: 0, webFetches: 0, costUsd: 0 }, note: "n" });
  });

  it("keeps notes when a name is saved again", async () => {
    await s.insertResearch([row(1, "Alpha"), row(2, "Alpha")]);
    await s.upsertPossible("alpha", id(1));
    expect(await s.setPossibleNotes("alpha", "Liked by the board")).toBe(true);
    await s.upsertPossible("alpha", id(2));
    expect(await s.listPossible()).toMatchObject([{ key: "alpha", research_id: id(2), notes: "Liked by the board" }]);
    expect(await s.setPossibleNotes("missing", "x")).toBe(false);
    expect(await s.deletePossible("alpha")).toBe(true);
    expect(await s.deletePossible("alpha")).toBe(false);
  });
});
