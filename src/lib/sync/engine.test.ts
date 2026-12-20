import { afterEach, describe, expect, it } from "vitest";
import type { GymDB } from "../db";
import { createSyncEngine } from "./engine";
import { newTestDb } from "./test-helpers";

let db: GymDB;
afterEach(async () => {
  if (db) await db.delete();
});

// Every table read fails while `down` is true, then serves empty pages.
function flakyClient() {
  const state = { down: true, reads: 0 };
  const client = {
    from() {
      return {
        upsert: async () => ({ error: null }),
        select: (_c: string, o?: { head?: boolean }) => {
          if (o?.head) return Promise.resolve({ count: 0, error: null });
          const q = {
            gt: () => q,
            order: () => q,
            range: async () => {
              state.reads += 1;
              return state.down
                ? { data: null, error: { message: "offline" } }
                : { data: [], error: null };
            },
          };
          return q;
        },
      };
    },
    channel: () => {
      const ch = { on: () => ch, subscribe: () => ch };
      return ch;
    },
    removeChannel: async () => undefined,
  };
  return { client: client as never, state };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitFor(check: () => boolean, ms = 2000) {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error("timed out");
    await sleep(5);
  }
}

describe("sync engine", () => {
  it("retries a failed first pull instead of giving up", async () => {
    db = await newTestDb();
    const { client, state } = flakyClient();
    const engine = createSyncEngine({ client, db, pullRetryMs: [10] });
    const events: string[] = [];
    engine.on((e) => events.push(e.kind));

    await engine.start();
    expect(events).toContain("error");

    state.down = false;
    events.length = 0;
    await waitFor(() => events.join(",").includes("pulling,idle"));
    expect(events).not.toContain("error");

    await engine.stop();
  });

  it("stops retrying once sync is stopped", async () => {
    db = await newTestDb();
    const { client, state } = flakyClient();
    const engine = createSyncEngine({ client, db, pullRetryMs: [10] });

    await engine.start();
    await engine.stop();
    const before = state.reads;
    await sleep(60);
    expect(state.reads).toBe(before);
  });
});
