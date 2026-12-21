import { config } from "../../config";
import defaultRules from "../../rules.json";
import type { Rules } from "./rules";
import { store } from "./store";

export type AppSettings = {
  businessContext: string;
  modelGenerate: string;
  modelResearch: string;
  maxNamesPerRun: number;
};

export const DEFAULT_RULES = defaultRules as Rules;

export const loadRules = () => store().getSetting<Rules>("rules", DEFAULT_RULES);

export const saveRules = (rules: Rules) => store().setSetting("rules", rules);

export async function loadSettings(): Promise<AppSettings> {
  const s = store();
  const [businessContext, modelGenerate, modelResearch, maxNamesPerRun] = await Promise.all([
    s.getSetting("businessContext", config.businessContext),
    s.getSetting("modelGenerate", config.models.generate),
    s.getSetting("modelResearch", config.models.research),
    s.getSetting("maxNamesPerRun", config.maxNamesPerRun),
  ]);
  return { businessContext, modelGenerate, modelResearch, maxNamesPerRun };
}

export async function saveSettings(patch: Partial<AppSettings>) {
  await Promise.all(Object.entries(patch).flatMap(([k, v]) => (v === undefined ? [] : [store().setSetting(k, v)])));
}

export type GoDaddyStatus = { state: "ok" | "denied" | "error" | "unknown"; message: string; at: string | null };

export const getGoDaddyStatus = () =>
  store().getSetting<GoDaddyStatus>("godaddyStatus", { state: "unknown", message: "Not tested yet", at: null });

export const setGoDaddyStatus = (s: Omit<GoDaddyStatus, "at">) =>
  store().setSetting("godaddyStatus", { ...s, at: new Date().toISOString() });

export const isMockAi = () => process.env.MOCK_AI === "1";
export const isMockDomains = () => process.env.MOCK_DOMAINS === "1";
