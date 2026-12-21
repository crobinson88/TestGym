import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const g = globalThis as unknown as { __namelabDb?: Database.Database };

export function db(): Database.Database {
  if (g.__namelabDb) return g.__namelabDb;
  const dir = path.join(process.cwd(), "data");
  fs.mkdirSync(dir, { recursive: true });
  const d = new Database(path.join(dir, "namelab.db"));
  d.pragma("journal_mode = WAL");
  d.exec(`
    create table if not exists settings (key text primary key, value text not null);
    create table if not exists runs (
      id text primary key, kind text not null, created_at text not null, input text,
      model text, usage text, note text
    );
    create table if not exists names (
      key text primary key, name text not null, meaning text, com text,
      run_id text, created_at text not null
    );
    create table if not exists research (
      id text primary key, batch_id text not null, name text not null, key text not null,
      status text not null, progress text not null, result text, error text,
      linkedin_manual text not null default 'not_checked', dismissed integer not null default 0,
      usage text, created_at text not null, updated_at text not null
    );
    create index if not exists research_key on research(key);
    create table if not exists possible (
      key text primary key, research_id text not null, notes text not null default '',
      saved_at text not null
    );
  `);
  d.prepare(
    `update research set status='error', error='Interrupted when the app restarted. Re-run it.', updated_at=?
     where status in ('queued','running')`,
  ).run(new Date().toISOString());
  g.__namelabDb = d;
  return d;
}

export function getSetting<T>(key: string, fallback: T): T {
  const row = db().prepare("select value from settings where key=?").get(key) as { value: string } | undefined;
  if (!row) return fallback;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return fallback;
  }
}

export function setSetting(key: string, value: unknown) {
  db()
    .prepare("insert into settings(key,value) values(?,?) on conflict(key) do update set value=excluded.value")
    .run(key, JSON.stringify(value));
}
