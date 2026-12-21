import { after } from "next/server";
import { config } from "../../config";
import { friendlyError } from "./anthropic";
import { checkDomainDetailed } from "./domains";
import { mockResearch, researchWithClaude, type AiStage } from "./research";
import { buildResult } from "./researchResult";
import { cleanName, nameKey } from "./rules";
import { isMockAi, loadSettings } from "./settings";
import { store, type ResearchDb, type ResearchPatch } from "./store";
import type { LinkedInManual, Progress, ResearchRow } from "./types";

const freshProgress = (): Progress => ({ com: "pending", companies: "pending", linkedin: "pending", trademark: "pending" });

const STALE_AFTER_MS = (config.researchTimeLimitSec + 90) * 1000;
const STALE_MESSAGE = "Stopped before finishing (the server ran out of time). Re-run it.";
const TIMEOUT_MESSAGE = `Ran past the ${Math.round(config.researchTimeLimitSec / 60)}-minute limit for one name. Re-run it.`;

function toRow(r: ResearchDb, saved: Set<string>): ResearchRow {
  const result = r.result ? { ...r.result, linkedin: { ...r.result.linkedin, manual: r.linkedin_manual } } : null;
  return {
    id: r.id,
    batchId: r.batch_id,
    name: r.name,
    status: r.status,
    progress: r.progress,
    result,
    error: r.error,
    linkedinManual: r.linkedin_manual,
    usage: r.usage,
    saved: saved.has(r.id),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

const savedIds = async () => new Set((await store().listPossible()).map((p) => p.research_id));

export async function getRow(id: string): Promise<ResearchRow | null> {
  const r = await store().getResearch(id);
  return r ? toRow(r, await savedIds()) : null;
}

export async function listRows(): Promise<ResearchRow[]> {
  const [rows, saved] = await Promise.all([store().listResearch(), savedIds()]);
  return rows.map((r) => toRow(r, saved));
}

const update = (id: string, patch: ResearchPatch) => store().updateResearch(id, patch);

async function runJob(row: ResearchDb) {
  const id = row.id;
  const progress: Progress = { ...freshProgress(), com: "running" };
  await update(id, { progress, error: null });
  const signal = AbortSignal.timeout(config.researchTimeLimitSec * 1000);
  let writes = Promise.resolve();
  const setStage = (stage: AiStage) => {
    if (progress[stage] !== "pending") return;
    progress[stage] = "running";
    const snapshot = { ...progress };
    writes = writes.then(() => update(id, { progress: snapshot })).catch(() => {});
  };
  try {
    const domain = await checkDomainDetailed(row.name);
    progress.com = domain.status === "error" ? "error" : "done";
    await update(id, { progress });
    const settings = await loadSettings();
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
        signal,
      }));
    }
    await writes;
    progress.companies = progress.linkedin = progress.trademark = "done";
    const fresh = await store().getResearch(id);
    const result = buildResult(row.name, domain, output, fresh?.linkedin_manual ?? row.linkedin_manual);
    await update(id, { status: "done", progress, result, usage });
  } catch (e) {
    await writes;
    for (const s of ["companies", "linkedin", "trademark"] as const) if (progress[s] !== "done") progress[s] = "error";
    await update(id, { status: "error", progress, error: signal.aborted ? TIMEOUT_MESSAGE : friendlyError(e) }).catch(() => {});
  }
}

/**
 * Starts queued research, at most `researchConcurrency` at once across everyone using the app.
 * Each job runs after the response is sent, inside this same serverless call, so whoever has
 * the Research page open keeps the queue moving. A job left "running" past the time limit is
 * marked as an error, since the server that ran it is gone.
 */
export async function pump() {
  const s = store();
  await s.failStale(new Date(Date.now() - STALE_AFTER_MS), STALE_MESSAGE);
  const claimed = await s.claimResearch(config.researchConcurrency);
  if (claimed.length) after(() => Promise.all(claimed.map(runJob)));
  return claimed.length;
}

export async function startResearch(names: string[]): Promise<{ batchId: string }> {
  const batchId = crypto.randomUUID();
  const at = new Date().toISOString();
  const rows: ResearchDb[] = names.map((raw) => {
    const name = cleanName(raw);
    return {
      id: crypto.randomUUID(),
      batch_id: batchId,
      name,
      key: nameKey(name),
      status: "queued",
      progress: freshProgress(),
      result: null,
      error: null,
      linkedin_manual: "not_checked",
      dismissed: false,
      usage: null,
      created_at: at,
      updated_at: at,
    };
  });
  await store().insertResearch(rows);
  await pump();
  return { batchId };
}

export async function rerun(id: string): Promise<ResearchRow | null> {
  const row = await store().getResearch(id);
  if (!row) return null;
  if (row.status !== "running" && row.status !== "queued") {
    await update(id, { status: "queued", progress: freshProgress(), result: null, error: null, usage: null, dismissed: false });
    await pump();
  }
  return getRow(id);
}

export async function setLinkedIn(id: string, manual: LinkedInManual) {
  await update(id, { linkedin_manual: manual });
}

export async function dismiss(id: string) {
  await update(id, { dismissed: true });
}
