import Anthropic from "@anthropic-ai/sdk";
import fs from "node:fs";
import path from "node:path";
import { config } from "../../config";
import type { Usage } from "./types";

export const FALLBACK_BETA = "server-side-fallback-2026-07-01";

const g = globalThis as unknown as { __anthropic?: Anthropic };
export const anthropic = () => (g.__anthropic ??= new Anthropic());

export const emptyUsage = (): Usage => ({ inputTokens: 0, outputTokens: 0, webSearches: 0, webFetches: 0, costUsd: 0 });

type ApiUsage = {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  server_tool_use?: { web_search_requests?: number; web_fetch_requests?: number } | null;
};

export function addUsage(total: Usage, model: string, u: ApiUsage): Usage {
  const price = config.pricesPerMTok[model] ?? { input: 4, output: 20 };
  const cacheWrite = u.cache_creation_input_tokens ?? 0;
  const cacheRead = u.cache_read_input_tokens ?? 0;
  const searches = u.server_tool_use?.web_search_requests ?? 0;
  const fetches = u.server_tool_use?.web_fetch_requests ?? 0;
  const cost =
    ((u.input_tokens + cacheWrite * 1.25 + cacheRead * 0.1) * price.input + u.output_tokens * price.output) / 1e6 +
    (searches * config.webSearchPerThousand) / 1000;
  return {
    inputTokens: total.inputTokens + u.input_tokens + cacheWrite + cacheRead,
    outputTokens: total.outputTokens + u.output_tokens,
    webSearches: total.webSearches + searches,
    webFetches: total.webFetches + fetches,
    costUsd: total.costUsd + cost,
  };
}

export function loadPrompt(file: string, vars: Record<string, string>): string {
  const raw = fs.readFileSync(path.join(process.cwd(), "prompts", file), "utf8");
  return raw.replace(/\{\{(\w+)\}\}/g, (m, k: string) => (k in vars ? vars[k] : m));
}

const KEY_HINT = process.env.VERCEL
  ? "Add ANTHROPIC_API_KEY in Vercel's environment variables, then redeploy."
  : "Add ANTHROPIC_API_KEY to .env.local, or run with MOCK_AI=1.";

export function friendlyError(e: unknown): string {
  if (e instanceof Anthropic.APIUserAbortError) return "Stopped: it ran past the time limit.";
  if (e instanceof Anthropic.AuthenticationError) return `Anthropic API key is missing or invalid. ${KEY_HINT}`;
  if (e instanceof Anthropic.RateLimitError) return "Anthropic rate limit hit. Wait a minute and try again.";
  if (e instanceof Anthropic.APIConnectionError) return "Couldn't reach the Anthropic API. Check your connection.";
  if (e instanceof Anthropic.APIError) return `Anthropic API error ${e.status}: ${e.message}`;
  if (e instanceof Error && /api key|apiKey|authentication/i.test(e.message)) {
    return `Anthropic API key is missing. ${KEY_HINT}`;
  }
  return e instanceof Error ? e.message : String(e);
}
