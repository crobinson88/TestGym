#!/usr/bin/env node
// Claude Code hook → Workstream Command Center / Session Sticky.
//
// Cross-platform port of scripts/workstream-hook.sh: plain Node, no bash, jq or
// curl, so the same file runs on Windows, macOS and Claude Code cloud sessions.
// Wired to SessionStart / Notification / Stop / SessionEnd; Claude Code pipes
// the hook payload as JSON on stdin.
//
// Auth, first match wins:
//   WORKSTREAM_TOKEN          → rpc/workstream_report with the public anon key.
//                               The token can only touch `workstreams`.
//   WORKSTREAM_TOKEN_VIA_PROXY=1 → the same call with p_token null: a Claude Code
//                               cloud environment's network secret injects the
//                               token as the X-Workstream-Token header, so it
//                               never sits in a variable or the setup script.
//   SUPABASE_SERVICE_ROLE_KEY → rpc/workstream_upsert (the original Mac setup).
// Read from the environment first, then ~/.claude/workstream.env.
//
// WORKSTREAM_ONLY_EMAIL_SHA256 (shared/organization cloud environments): only
// report sessions whose CLAUDE_CODE_USER_EMAIL hashes to this, so teammates'
// sessions in the same environment never land on the owner's note. A hash,
// not the address, because setup scripts are readable by the whole org.
//
// Never fails a turn: every error is swallowed and the exit code is always 0.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const DEFAULT_SUPABASE_URL = "https://rgslyxzeyjiypzilpxpf.supabase.co";
// Publishable by design: it ships in the PWA bundle. RLS and the token gate do
// the protecting.
export const DEFAULT_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJnc2x5eHpleWppeXB6aWxweHBmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkwNzA0MDQsImV4cCI6MjA5NDY0NjQwNH0.LxCjHC0xTvm8jPZvsUy6SyEJvqs2Vziyd5qPCYKRDkg";
const TIMEOUT_MS = 4000;

export function parseEnvFile(text) {
  const out = {};
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let value = m[2].trim();
    const quoted = value.match(/^(['"])(.*)\1$/);
    value = quoted ? quoted[2] : value.replace(/\s+#.*$/, "");
    out[m[1]] = value;
  }
  return out;
}

export function resolveConfig(env, fileVars = {}) {
  const pick = (k) => env[k] || fileVars[k] || "";
  return {
    url: (pick("SUPABASE_URL") || DEFAULT_SUPABASE_URL).replace(/\/+$/, ""),
    anonKey: pick("SUPABASE_ANON_KEY") || DEFAULT_ANON_KEY,
    token: pick("WORKSTREAM_TOKEN"),
    tokenViaProxy: pick("WORKSTREAM_TOKEN_VIA_PROXY") === "1",
    onlyEmailSha256: pick("WORKSTREAM_ONLY_EMAIL_SHA256").toLowerCase(),
    serviceKey: pick("SUPABASE_SERVICE_ROLE_KEY"),
  };
}

// Cloud sessions carry `cse_<id>`; the session's page is claude.ai/code/session_<id>.
export function cloudSessionUrl(remoteId) {
  if (!remoteId) return null;
  const id = String(remoteId).replace(/^(cse_|session_)/, "");
  return /^[A-Za-z0-9]+$/.test(id) ? `https://claude.ai/code/session_${id}` : null;
}

const EVENTS = {
  SessionStart: ["in_progress", "Session started"],
  Notification: ["waiting_input", null],
  Stop: ["completed", "Turn finished"],
  // A session that ends without a Stop (crash, closed terminal) would otherwise
  // sit on the board as running until the stale window catches it.
  SessionEnd: ["completed", "Session ended"],
  PostToolUse: ["in_progress", "Session named"],
};

// Cloud sessions name themselves with the set_session_title tool ("TGM Core //
// …"); that name is the claude.ai sidebar title, so it becomes the row's label.
// Sent as metadata, which the RPC merges, so the per-turn repo/branch title
// never overwrites it. A session renaming *another* session is ignored.
export function sessionLabel(payload, env = {}) {
  const tool = String((payload && payload.tool_name) || "");
  if (!/set_session_title$/.test(tool)) return null;
  const input = (payload && payload.tool_input) || {};
  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title) return null;
  if (input.session_id) {
    const own = cloudSessionUrl(env.CLAUDE_CODE_REMOTE_SESSION_ID);
    if (!own || own !== cloudSessionUrl(input.session_id)) return null;
  }
  return title.slice(0, 200);
}

export function buildReport(payload, env = {}, branch = "") {
  const sessionId = payload && payload.session_id;
  if (!sessionId) return null;
  const event = payload.hook_event_name || "";
  const label = event === "PostToolUse" ? sessionLabel(payload, env) : null;
  if (event === "PostToolUse" && !label) return null;
  const cwd = payload.cwd || "";
  const message = typeof payload.message === "string" ? payload.message : "";
  const [status, action] = EVENTS[event] || ["in_progress", message || event || "Working"];
  const project = cwd.split(/[\\/]+/).filter(Boolean).pop() || "Claude Code";
  const cleanBranch = branch && branch !== "HEAD" ? branch : "";
  const metadata = { cwd, branch: cleanBranch };
  if (label) metadata.label = label;
  const url = cloudSessionUrl(env.CLAUDE_CODE_REMOTE_SESSION_ID);
  if (url) {
    metadata.remote = true;
    metadata.url = url;
  }
  return {
    p_type: "code_cli",
    p_source_id: String(sessionId),
    p_title: cleanBranch ? `${project} (${cleanBranch})` : project,
    p_status: status,
    p_last_action: (action || message || "Waiting for your input").slice(0, 500),
    p_metadata: metadata,
  };
}

function isJwt(key) {
  return /^eyJ[\w-]*\.[\w-]+\.[\w-]+$/.test(key);
}

// Token beats service key: it's the narrower credential, so a machine that has
// both never uses more access than it needs.
export function emailSha256(email) {
  return createHash("sha256").update(String(email).trim().toLowerCase(), "utf8").digest("hex");
}

// No filter → everyone's sessions report (personal machines and environments).
export function isOwnSession(cfg, env) {
  if (!cfg.onlyEmailSha256) return true;
  const email = env.CLAUDE_CODE_USER_EMAIL;
  return Boolean(email) && emailSha256(email) === cfg.onlyEmailSha256;
}

export function buildRequest(cfg, report) {
  if (cfg.token || cfg.tokenViaProxy) {
    const headers = { apikey: cfg.anonKey, "Content-Type": "application/json" };
    if (isJwt(cfg.anonKey)) headers.Authorization = `Bearer ${cfg.anonKey}`;
    // p_token has no default in the RPC, so proxy mode sends an explicit null
    // and the database reads the injected header instead.
    const body = { p_token: cfg.token || null, ...report };
    return { url: `${cfg.url}/rest/v1/rpc/workstream_report`, headers, body };
  }
  if (cfg.serviceKey) {
    return {
      url: `${cfg.url}/rest/v1/rpc/workstream_upsert`,
      headers: { apikey: cfg.serviceKey, Authorization: `Bearer ${cfg.serviceKey}`, "Content-Type": "application/json" },
      body: report,
    };
  }
  return null;
}

function gitBranch(cwd) {
  if (!cwd) return "";
  try {
    return execFileSync("git", ["-C", cwd, "rev-parse", "--abbrev-ref", "HEAD"], {
      encoding: "utf8",
      timeout: 2000,
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    }).trim();
  } catch {
    return "";
  }
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

async function main() {
  let fileVars = {};
  const envFile = process.env.WORKSTREAM_ENV_FILE || join(homedir(), ".claude", "workstream.env");
  try {
    fileVars = parseEnvFile(readFileSync(envFile, "utf8"));
  } catch {
    // Env-only (cloud) or not configured.
  }
  const cfg = resolveConfig(process.env, fileVars);
  if (!isOwnSession(cfg, process.env)) return;
  const payload = JSON.parse((await readStdin()) || "{}");
  const report = buildReport(payload, process.env, gitBranch(payload.cwd));
  if (!report) return;
  const req = buildRequest(cfg, report);
  if (!req) return;
  await fetch(req.url, {
    method: "POST",
    headers: req.headers,
    body: JSON.stringify(req.body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  main()
    .catch(() => {})
    .finally(() => process.exit(0));
}
