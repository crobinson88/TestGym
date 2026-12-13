import {
  BarChart3,
  BookOpen,
  Car,
  CheckSquare,
  Clock,
  HardHat,
  History,
  Languages,
  ListChecks,
  Receipt,
  TrendingUp,
  UtensilsCrossed,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type ModuleKey =
  | "today"
  | "tasks"
  | "stats"
  | "time"
  | "history"
  | "food"
  | "expenses"
  | "split"
  | "shares"
  | "french"
  | "permit"
  | "hic"
  | "reading";

export type ModuleGroup = "Daily" | "Health" | "Money" | "Study";

export interface AppModule {
  key: ModuleKey;
  to: string;
  label: string;
  icon: LucideIcon;
  group: ModuleGroup;
  // Other path prefixes that belong to this module (for the active highlight).
  also?: readonly string[];
}

// Every destination in one place: the bottom nav, the More grid and the desktop
// sidebar all read this, so a module added here shows up in all three.
export const MODULES: readonly AppModule[] = [
  { key: "today", to: "/", label: "Today", icon: ListChecks, group: "Daily", also: ["/add", "/add-cardio"] },
  { key: "tasks", to: "/tdl", label: "Tasks", icon: CheckSquare, group: "Daily" },
  { key: "time", to: "/time", label: "Time", icon: Clock, group: "Daily" },
  { key: "stats", to: "/dashboard", label: "Stats", icon: BarChart3, group: "Daily" },
  { key: "history", to: "/history", label: "Gym history", icon: History, group: "Health" },
  { key: "food", to: "/food", label: "Food", icon: UtensilsCrossed, group: "Health" },
  { key: "shares", to: "/shares", label: "Shares", icon: TrendingUp, group: "Money" },
  { key: "expenses", to: "/expenses", label: "Expenses", icon: Wallet, group: "Money" },
  { key: "split", to: "/venmo", label: "Split", icon: Receipt, group: "Money" },
  { key: "french", to: "/french", label: "French", icon: Languages, group: "Study" },
  { key: "permit", to: "/driving", label: "Permit", icon: Car, group: "Study" },
  { key: "hic", to: "/hic", label: "HIC", icon: HardHat, group: "Study" },
  { key: "reading", to: "/reading", label: "Reading", icon: BookOpen, group: "Study" },
];

export const MODULE_GROUPS: readonly ModuleGroup[] = ["Daily", "Health", "Money", "Study"];

const BY_KEY = new Map(MODULES.map((m) => [m.key, m]));

export function moduleByKey(key: ModuleKey): AppModule {
  return BY_KEY.get(key)!;
}

export const PINNED_STORAGE_KEY = "nav:pinned";
export const PINNED_COUNT = 3;
export const DEFAULT_PINNED: readonly ModuleKey[] = ["today", "tasks", "stats"];

// The three modules pinned to the bottom nav. Whatever is stored, unknown keys
// and repeats are dropped and the defaults fill any gap, so the nav always has
// exactly three tabs.
export function resolvePinned(stored: string | null | undefined): ModuleKey[] {
  let raw: unknown = null;
  try {
    raw = stored ? JSON.parse(stored) : null;
  } catch {
    raw = null;
  }
  const out: ModuleKey[] = [];
  if (Array.isArray(raw)) {
    for (const k of raw) {
      if (typeof k === "string" && BY_KEY.has(k as ModuleKey) && !out.includes(k as ModuleKey)) out.push(k as ModuleKey);
      if (out.length === PINNED_COUNT) break;
    }
  }
  for (const k of DEFAULT_PINNED) {
    if (out.length === PINNED_COUNT) break;
    if (!out.includes(k)) out.push(k);
  }
  for (const m of MODULES) {
    if (out.length === PINNED_COUNT) break;
    if (!out.includes(m.key)) out.push(m.key);
  }
  return out;
}

// Pinning a module puts it in the given slot; if it was already pinned
// elsewhere the two swap, so a module never appears twice.
export function pinModule(pinned: readonly ModuleKey[], key: ModuleKey, slot: number): ModuleKey[] {
  const next = [...pinned];
  const i = Math.max(0, Math.min(PINNED_COUNT - 1, slot));
  const existing = next.indexOf(key);
  if (existing === i) return next;
  if (existing >= 0) next[existing] = next[i];
  next[i] = key;
  return next;
}

function matches(pathname: string, prefix: string): boolean {
  if (prefix === "/") return pathname === "/";
  return pathname === prefix || pathname.startsWith(prefix + "/");
}

export function activeModuleKey(pathname: string): ModuleKey | null {
  let best: { key: ModuleKey; len: number } | null = null;
  for (const m of MODULES) {
    for (const p of [m.to, ...(m.also ?? [])]) {
      if (matches(pathname, p) && (!best || p.length > best.len)) best = { key: m.key, len: p.length };
    }
  }
  return best?.key ?? null;
}

// Screens that are a task in themselves (a form, a test, a document): the nav
// steps aside so the screen's own bottom bar owns the thumb zone.
export function isFormRoute(pathname: string): boolean {
  if (/(^|\/)add(-[a-z]+)?(\/|$)/.test(pathname)) return true;
  if (pathname === "/food/goals") return true;
  if (/^\/shares\/stock\/[^/]+\/(model|annotate)\/?$/.test(pathname)) return true;
  if (/^\/(french|driving|hic)\/test(\/|$)/.test(pathname)) return true;
  if (/^\/french\/chat\/?$/.test(pathname)) return true;
  return false;
}
