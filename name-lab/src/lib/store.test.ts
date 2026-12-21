import { describe, expect, it } from "vitest";
import { MemoryStore, type ResearchDb } from "./store";

const row = (name: string, status: ResearchDb["status"] = "queued", at = "2026-12-01T00:00:00.000Z"): ResearchDb => ({
  id: name,
  batch_id: "b",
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

describe("MemoryStore research queue", () => {
  it("never runs more than the limit at once, oldest first", async () => {
    const s = new MemoryStore();
    await s.insertResearch([row("Running", "running"), row("Bravo"), row("Alpha"), row("Late", "queued", "2026-12-02T00:00:00.000Z")]);
    const first = await s.claimResearch(3);
    expect(first.map((r) => r.name)).toEqual(["Alpha", "Bravo"]);
    expect(await s.claimResearch(3)).toEqual([]);
    await s.updateResearch("Alpha", { status: "done" });
    expect((await s.claimResearch(3)).map((r) => r.name)).toEqual(["Late"]);
  });

  it("marks long-silent running jobs as errors", async () => {
    const s = new MemoryStore();
    await s.insertResearch([row("Old", "running", "2026-12-01T00:00:00.000Z"), row("New", "running", "2026-12-21T00:00:00.000Z")]);
    await s.failStale(new Date("2026-12-10T00:00:00.000Z"), "Stopped");
    expect((await s.getResearch("Old"))?.status).toBe("error");
    expect((await s.getResearch("Old"))?.error).toBe("Stopped");
    expect((await s.getResearch("New"))?.status).toBe("running");
  });

  it("keeps notes when a name is saved again", async () => {
    const s = new MemoryStore();
    await s.upsertPossible("alpha", "r1");
    await s.setPossibleNotes("alpha", "Liked by the board");
    await s.upsertPossible("alpha", "r2");
    expect(await s.listPossible()).toMatchObject([{ key: "alpha", research_id: "r2", notes: "Liked by the board" }]);
    expect(await s.setPossibleNotes("missing", "x")).toBe(false);
  });
});
