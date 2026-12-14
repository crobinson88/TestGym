import { afterEach, describe, expect, it } from "vitest";
import type { GymDB } from "../db";
import type { SmokingLogRow } from "../database.types";
import { createPull } from "./pull";
import { newTestDb } from "./test-helpers";

let db: GymDB;
afterEach(async () => {
  if (db) await db.delete();
});

function smokingRow(i: number): SmokingLogRow {
  const ts = `2026-11-0${i}T12:00:00.000Z`;
  return {
    id: `00000000-0000-4000-8000-00000000000${i}`,
    log_date: `2026-11-0${i}`,
    smoked: false,
    cigarettes: 0,
    client_id: null,
    user_id: null,
    created_at: ts,
    updated_at: ts,
    deleted_at: null,
  };
}

// Serves `smoking_logs` from `server`; every other table is empty. Records the
// `since` each table was fetched with (null = full fetch).
function serverClient(server: SmokingLogRow[], opts: { countFails?: boolean } = {}) {
  const fetchedSince: Record<string, string | null> = {};
  const client = {
    from(table: string) {
      const rows = table === "smoking_logs" ? server : [];
      return {
        select: (_cols: string, o?: { head?: boolean }) => {
          if (o?.head) {
            return Promise.resolve(
              opts.countFails
                ? { count: null, error: { message: "boom" } }
                : { count: rows.length, error: null },
            );
          }
          let since: string | null = null;
          const q = {
            gt: (_c: string, v: string) => {
              since = v;
              return q;
            },
            order: () => q,
            range: async () => {
              fetchedSince[table] = since;
              return { data: rows.filter((r) => !since || r.updated_at > since), error: null };
            },
          };
          return q;
        },
      };
    },
  };
  return { client: client as never, fetchedSince };
}

describe("pull", () => {
  it("refetches a table in full when local rows went missing behind the mark", async () => {
    db = await newTestDb();
    const server = [1, 2, 3].map(smokingRow);
    await db.smoking_logs.put({ ...server[2], sync_status: "synced" });
    await db.meta.put({
      key: "last_pull_smoking_logs",
      value: server[2].updated_at,
      updated_at: server[2].updated_at,
    });

    const { client, fetchedSince } = serverClient(server);
    await createPull({ client, db }).pull();

    expect(fetchedSince.smoking_logs).toBeNull();
    expect(await db.smoking_logs.count()).toBe(3);
  });

  it("stays incremental when the local copy is complete", async () => {
    db = await newTestDb();
    const server = [1, 2].map(smokingRow);
    for (const r of server) await db.smoking_logs.put({ ...r, sync_status: "synced" });
    await db.meta.put({
      key: "last_pull_smoking_logs",
      value: server[1].updated_at,
      updated_at: server[1].updated_at,
    });

    const { client, fetchedSince } = serverClient(server);
    await createPull({ client, db }).pull();

    expect(fetchedSince.smoking_logs).toBe(server[1].updated_at);
  });

  it("stays incremental when the count can't be read", async () => {
    db = await newTestDb();
    const server = [1, 2].map(smokingRow);
    await db.meta.put({
      key: "last_pull_smoking_logs",
      value: server[1].updated_at,
      updated_at: server[1].updated_at,
    });

    const { client, fetchedSince } = serverClient(server, { countFails: true });
    await createPull({ client, db }).pull();

    expect(fetchedSince.smoking_logs).toBe(server[1].updated_at);
  });

  it("pages through rows that share an updated_at without skipping or repeating any", async () => {
    db = await newTestDb();
    const ts = "2026-11-01T12:00:00.000Z";
    const server = Array.from({ length: 2500 }, (_, i) => ({
      ...smokingRow(1),
      id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
      log_date: "2026-11-01",
      created_at: ts,
      updated_at: ts,
    }));

    // Postgres gives no order among ties: unless `id` breaks them, every page
    // request sees the rows in a fresh order.
    let seed = 1;
    const shuffled = () =>
      [...server].sort(() => {
        seed = (seed * 16807) % 2147483647;
        return seed % 3 - 1;
      });
    const client = {
      from(table: string) {
        return {
          select: (_c: string, o?: { head?: boolean }) => {
            if (o?.head) return Promise.resolve({ count: 0, error: null });
            const keys: string[] = [];
            const q = {
              gt: () => q,
              order: (col: string) => {
                keys.push(col);
                return q;
              },
              range: async (from: number, to: number) => {
                if (table !== "smoking_logs") return { data: [], error: null };
                const rows = keys.includes("id")
                  ? [...server].sort((a, b) => a.id.localeCompare(b.id))
                  : shuffled();
                return { data: rows.slice(from, to + 1), error: null };
              },
            };
            return q;
          },
        };
      },
    };

    await createPull({ client: client as never, db }).pull();
    expect(await db.smoking_logs.count()).toBe(2500);
  });

  it("keeps pulling the other tables when one fails, then reports it", async () => {
    db = await newTestDb();
    const server = [1, 2].map(smokingRow);
    const client = {
      from(table: string) {
        return {
          select: (_c: string, o?: { head?: boolean }) => {
            if (o?.head) return Promise.resolve({ count: 0, error: null });
            const q = {
              gt: () => q,
              order: () => q,
              range: async () =>
                table === "sets"
                  ? { data: null, error: { message: "boom" } }
                  : { data: table === "smoking_logs" ? server : [], error: null },
            };
            return q;
          },
        };
      },
    };

    await expect(createPull({ client: client as never, db }).pull()).rejects.toThrow(/sets/);
    expect(await db.smoking_logs.count()).toBe(2);
  });
});
