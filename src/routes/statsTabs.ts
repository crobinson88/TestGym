export const STATS_TABS = [
  { value: "today", label: "Today" },
  { value: "habits", label: "Habits" },
  { value: "gym", label: "Gym" },
  { value: "hours", label: "Hours" },
  { value: "body", label: "Body" },
  { value: "study", label: "Study" },
] as const;

export type StatsTab = (typeof STATS_TABS)[number]["value"];

export function parseStatsTab(raw: string | null): StatsTab {
  return STATS_TABS.find((t) => t.value === raw)?.value ?? "today";
}
