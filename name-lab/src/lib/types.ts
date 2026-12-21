export type ComStatus = "free" | "sale" | "taken" | "error";

export type GoDaddyResult = {
  available: boolean;
  definitive: boolean | null;
  price: number | null;
  currency: string;
  checkedAt: string;
};

export type DomainCheck = {
  status: ComStatus;
  label: string;
  price: number | null;
  currency: string;
  registrar: string | null;
  created: string | null;
  nameservers: string[];
  sources: string[];
  godaddy: GoDaddyResult | null;
  note?: string;
};

export type Usage = {
  inputTokens: number;
  outputTokens: number;
  webSearches: number;
  webFetches: number;
  costUsd: number;
};

export type Similar = {
  name: string;
  country: string | null;
  sector: string | null;
  size: string | null;
  url: string;
  note: string | null;
};

export type Mark = {
  mark: string;
  owner: string | null;
  number: string | null;
  classes: number[];
  status: string | null;
  office: string | null;
  url: string;
};

export type Rival = "none" | "loose" | "close";
export type Risk = "Low" | "Low–Med" | "Medium" | "Med–High" | "High";
export type LinkedInManual = "free" | "taken" | "not_checked";

export type ResearchResult = {
  name: string;
  com: DomainCheck & { listingUrl: string | null };
  similar: Similar[];
  rival: Rival;
  linkedin: { found: { name: string; url: string }[]; manual: LinkedInManual };
  trademark: { risk: Risk; reason: string; marks: Mark[] };
  summary: string;
  checked_at: string;
  unverified: string[];
};

export type Stage = "pending" | "running" | "done" | "error";
export type Progress = { com: Stage; companies: Stage; linkedin: Stage; trademark: Stage };

export type ResearchRow = {
  id: string;
  batchId: string;
  name: string;
  status: "queued" | "running" | "done" | "error";
  progress: Progress;
  result: ResearchResult | null;
  error: string | null;
  linkedinManual: LinkedInManual;
  usage: Usage | null;
  saved: boolean;
  createdAt: string;
  updatedAt: string;
};
