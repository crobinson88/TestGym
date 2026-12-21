import fs from "node:fs";
import path from "node:path";
import { config } from "../../config";
import { getSetting, setSetting } from "./db";
import type { Rules } from "./rules";

export type AppSettings = {
  businessContext: string;
  modelGenerate: string;
  modelResearch: string;
  maxNamesPerRun: number;
};

const rulesPath = () => path.join(process.cwd(), "rules.json");

export function loadRules(): Rules {
  return JSON.parse(fs.readFileSync(rulesPath(), "utf8")) as Rules;
}

export function saveRules(rules: Rules) {
  fs.writeFileSync(rulesPath(), JSON.stringify(rules, null, 2) + "\n");
}

export function loadSettings(): AppSettings {
  return {
    businessContext: getSetting("businessContext", config.businessContext),
    modelGenerate: getSetting("modelGenerate", config.models.generate),
    modelResearch: getSetting("modelResearch", config.models.research),
    maxNamesPerRun: getSetting("maxNamesPerRun", config.maxNamesPerRun),
  };
}

export function saveSettings(patch: Partial<AppSettings>) {
  for (const [k, v] of Object.entries(patch)) if (v !== undefined) setSetting(k, v);
}

export type GoDaddyStatus = { state: "ok" | "denied" | "error" | "unknown"; message: string; at: string | null };

export const getGoDaddyStatus = () =>
  getSetting<GoDaddyStatus>("godaddyStatus", { state: "unknown", message: "Not tested yet", at: null });

export const setGoDaddyStatus = (s: Omit<GoDaddyStatus, "at">) =>
  setSetting("godaddyStatus", { ...s, at: new Date().toISOString() });

export const isMockAi = () => process.env.MOCK_AI === "1";
export const isMockDomains = () => process.env.MOCK_DOMAINS === "1";
