import { EventEmitter } from "node:events";
import { config } from "../../config";
import { friendlyError } from "./anthropic";
import { db } from "./db";
import { checkDomainDetailed } from "./domains";
import { limiter } from "./limit";
import { mockResearch, researchWithClaude, type AiStage } from "./research";
import { buildResult } from "./researchResult";
import { cleanName, nameKey } from "./rules";
import { isMockAi, loadSettings } from "./settings";
import type { LinkedInManual, Progress, ResearchRow } from "./types";

type DbRow = {
  id: string;
  batch_id: string;
  name: string;
  status: ResearchRow["status"];
  progress: string;
  result: string | null;
  error: string | null;
  linkedin_manual: LinkedInManual;
  usage: string | null;
  created_at: string;
  updated_at: string;
  saved: number;
};

const g = globalThis as unknown as { __namelabJobs?: { events: EventEmitter; limit: ReturnType<typeof limiter> } };
const jobs = (g.__namelabJobs ??= { events: new EventEmitter().setMaxListeners(50), limit: limiter(config.researchConcurrency) });
export const researchEvents = jobs.events;

const freshProgress = (): Progress => ({ com: "pending", companies: "pending", linkedin: "pending", trademark: "pending" });

const SELECT = `select r.*, (p.key is not null) as saved from research r left join possible p on p.research_id = r.id`;

function toRow(r: DbRow): ResearchRow {
  const result = r.result ? JSON.parse(r.result) : null;
  if (result) result.linkedin.manual = r.linkedin_manual;
  return {
    id: r.id,
    batchId: r.batch_id,
    name: r.name,
    status: r.status,
    progress: JSON.parse(r.progress),
    result,
    error: r.error,
    linkedinManual: r.linkedin_manual,
    usage: r.usage ? JSON.parse(r.usage) : null,
    saved: !!r.saved,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function getRow(id: string): ResearchRow | null {
  const r = db().prepare(`${SELECT} where r.id=?`).get(id) as DbRow | undefined;
  return r ? toRow(r) : null;
}

export function listRows(): ResearchRow[] {
  return (db().prepare(`${SELECT} where r.dismissed=0 order by r.created_at desc, r.name`).all() as DbRow[]).map(toRow);
}

function update(id: string, patch: Partial<{ status: string; progress: Progress; result: unknown; error: string | null; usage: unknown }>) {
  const sets: string[] = ["updated_at=@updated_at"];
  const params: Record<string, unknown> = { id, updated_at: new Date().toISOString() };
  for (const [k, v] of Object.entries(patch)) {
    sets.push(`${k}=@${k}`);
    params[k] = typeof v === "object" && v !== null ? JSON.stringify(v) : v;
  }
  db().prepare(`update research set ${sets.join(",")} where id=@id`).run(params);
  const row = getRow(id);
  if (row) jobs.events.emit("update", row);
}

async function runJob(id: string) {
  const row = getRow(id);
  if (!row) return;
  const progress: Progress = { ...freshProgress(), com: "running" };
  update(id, { status: "running", progress, error: null });
  const setStage = (stage: AiStage) => {
    let changed = false;
    for (const s of ["companies", "linkedin", "trademark"] as const) {
      if (s === stage && progress[s] === "pending") {
        progress[s] = "running";
        changed = true;
      }
    }
    if (changed) update(id, { progress });
  };
  try {
    const domain = await checkDomainDetailed(row.name);
    progress.com = domain.status === "error" ? "error" : "done";
    update(id, { progress });
    const settings = loadSettings();
    let output;
    let usage = null;
    if (isMockAi()) {
      output = await mockResearch(row.name, domain, setStage);
    } else {
      ({ output, usage } = await researchWithClaude({
        name: row.name,
        domain,
        businessContext: settings.businessContext,
        model: settings.modelResearch,
        onStage: setStage,
      }));
    }
    progress.companies = progress.linkedin = progress.trademark = "done";
    const result = buildResult(row.name, domain, output, row.linkedinManual);
    update(id, { status: "done", progress, result, usage });
  } catch (e) {
    for (const s of ["companies", "linkedin", "trademark"] as const) if (progress[s] !== "done") progress[s] = "error";
    update(id, { status: "error", progress, error: friendlyError(e) });
  }
}

const enqueue = (id: string) => void jobs.limit(() => runJob(id));

export function startResearch(names: string[]): { batchId: string; rows: ResearchRow[] } {
  const batchId = crypto.randomUUID();
  const now = new Date().toISOString();
  const insert = db().prepare(
    `insert into research(id,batch_id,name,key,status,progress,created_at,updated_at) values(?,?,?,?,'queued',?,?,?)`,
  );
  const ids: string[] = [];
  for (const raw of names) {
    const name = cleanName(raw);
    const id = crypto.randomUUID();
    insert.run(id, batchId, name, nameKey(name), JSON.stringify(freshProgress()), now, now);
    ids.push(id);
  }
  const rows = ids.map((id) => getRow(id)!);
  for (const r of rows) jobs.events.emit("update", r);
  ids.forEach(enqueue);
  return { batchId, rows };
}

export function rerun(id: string): ResearchRow | null {
  const row = getRow(id);
  if (!row || row.status === "running" || row.status === "queued") return row;
  update(id, { status: "queued", progress: freshProgress(), result: null, error: null, usage: null });
  db().prepare("update research set dismissed=0 where id=?").run(id);
  enqueue(id);
  return getRow(id);
}

export function setLinkedIn(id: string, manual: LinkedInManual) {
  db().prepare("update research set linkedin_manual=? where id=?").run(manual, id);
  const row = getRow(id);
  if (row) jobs.events.emit("update", row);
  return row;
}

export function dismiss(id: string) {
  db().prepare("update research set dismissed=1 where id=?").run(id);
}
