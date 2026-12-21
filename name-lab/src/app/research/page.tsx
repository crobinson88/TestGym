"use client";

import { ArrowLeft, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Disclaimer } from "@/components/Disclaimer";
import { ResultCard } from "@/components/ResultCard";
import { EmptyState, LinkButton, Skeleton, StepIndicator } from "@/components/ui";
import type { ResearchRow } from "@/lib/types";
import { fmtDate, usageLine } from "@/lib/view";

export default function ResearchPage() {
  const [rows, setRows] = useState<ResearchRow[] | null>(null);

  const active = !!rows?.some((r) => r.status === "queued" || r.status === "running");

  useEffect(() => {
    let stop = false;
    const load = () =>
      fetch("/api/research")
        .then((r) => r.json())
        .then((d: { rows?: ResearchRow[] }) => {
          if (stop || !d.rows) return;
          setRows((prev) => {
            const saved = new Set((prev ?? []).filter((r) => r.saved).map((r) => r.id));
            return d.rows!.map((r) => (saved.has(r.id) ? { ...r, saved: true } : r));
          });
        })
        .catch(() => setRows((prev) => prev ?? []));
    load();
    // Polling also starts queued research on the server, so keep it going while anything is unfinished.
    const timer = active ? setInterval(load, 2500) : undefined;
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [active]);

  const batches = useMemo(() => {
    const map = new Map<string, ResearchRow[]>();
    for (const r of rows ?? []) map.set(r.batchId, [...(map.get(r.batchId) ?? []), r]);
    return [...map.values()];
  }, [rows]);

  const replace = (id: string) => (row: ResearchRow | null) =>
    setRows((prev) => (prev ?? []).flatMap((r) => (r.id !== id ? [r] : row ? [row] : [])));

  return (
    <div className="mx-auto max-w-[800px]">
      <StepIndicator step={2} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-title">Research</h1>
          <p className="mt-1 text-detail text-muted">.com, similar companies, LinkedIn and trademarks for each name, with a source for every finding.</p>
        </div>
        <LinkButton href="/generate" variant="ghost" icon={<ArrowLeft aria-hidden className="size-5" />}>Back to names</LinkButton>
      </div>

      {rows === null ? (
        <div className="mt-8 space-y-4"><Skeleton className="h-48" /><Skeleton className="h-48" /></div>
      ) : rows.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            icon={<Search className="size-8" />}
            title="No research yet"
            action={<LinkButton href="/generate" variant="primary">Generate names</LinkButton>}
          >
            Generate a list, tick the names you like, then choose Research selected.
          </EmptyState>
        </div>
      ) : (
        batches.map((batch) => {
          const done = batch.filter((r) => r.status === "done").length;
          const total = batch.reduce((a, r) => a + (r.usage?.costUsd ?? 0), 0);
          const tokens = batch.reduce(
            (a, r) => (r.usage ? { inputTokens: a.inputTokens + r.usage.inputTokens, outputTokens: a.outputTokens + r.usage.outputTokens, webSearches: a.webSearches + r.usage.webSearches, webFetches: a.webFetches + r.usage.webFetches, costUsd: total } : a),
            { inputTokens: 0, outputTokens: 0, webSearches: 0, webFetches: 0, costUsd: total },
          );
          return (
            <section key={batch[0].batchId} className="mt-8" aria-label={`Run from ${fmtDate(batch[0].createdAt)}`}>
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
                <h2 className="text-name">Run · {fmtDate(batch[0].createdAt)}</h2>
                <p className="text-caption text-muted">
                  {done} of {batch.length} done{tokens.inputTokens > 0 && ` · ${usageLine(tokens)}`}
                </p>
              </div>
              <div className="space-y-4">
                {batch.map((r) => <ResultCard key={r.id} row={r} onChange={replace(r.id)} />)}
              </div>
            </section>
          );
        })
      )}
      <Disclaimer />
    </div>
  );
}
