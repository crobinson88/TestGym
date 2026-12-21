"use client";

import { Bookmark, Check, Copy, Download, FileText, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Disclaimer } from "@/components/Disclaimer";
import { Button, EmptyState, ErrorNote, LinkButton, Pill, Segmented, Skeleton } from "@/components/ui";
import { toCsv, toMarkdown, type PossibleItem } from "@/lib/export";
import type { ComStatus, Risk } from "@/lib/types";
import { comPill, fmtDate, RISK_ORDER, rivalPill, riskTone } from "@/lib/view";

type RiskFilter = "all" | Risk;
type ComFilter = "all" | Exclude<ComStatus, "error">;
type Sort = "saved" | "name" | "risk" | "price";

export default function PossiblePage() {
  const [items, setItems] = useState<PossibleItem[] | null>(null);
  const [risk, setRisk] = useState<RiskFilter>("all");
  const [com, setCom] = useState<ComFilter>("all");
  const [sort, setSort] = useState<Sort>("saved");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/possible")
      .then((r) => r.json())
      .then((d) => setItems(d.items))
      .catch(() => setItems([]));
  }, []);

  const visible = useMemo(() => {
    const list = (items ?? []).filter(
      (i) => (risk === "all" || i.result.trademark.risk === risk) && (com === "all" || i.result.com.status === com),
    );
    const price = (i: PossibleItem) => i.result.com.price ?? Number.POSITIVE_INFINITY;
    if (sort === "name") list.sort((a, b) => a.result.name.localeCompare(b.result.name, "en", { sensitivity: "base" }));
    if (sort === "risk") list.sort((a, b) => RISK_ORDER.indexOf(a.result.trademark.risk) - RISK_ORDER.indexOf(b.result.trademark.risk));
    if (sort === "price") list.sort((a, b) => price(a) - price(b));
    return list;
  }, [items, risk, com, sort]);

  const count = (f: (i: PossibleItem) => boolean) => (items ?? []).filter(f).length;

  async function saveNotes(key: string, notes: string) {
    const res = await fetch(`/api/possible/${encodeURIComponent(key)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notes }),
    });
    if (!res.ok) setError("Couldn't save the note. Try again.");
  }

  async function remove(key: string) {
    const res = await fetch(`/api/possible/${encodeURIComponent(key)}`, { method: "DELETE" });
    if (!res.ok) return setError("Couldn't remove it. Try again.");
    setItems((prev) => (prev ?? []).filter((i) => i.key !== key));
    window.dispatchEvent(new Event("namelab:possible"));
  }

  function downloadCsv() {
    const blob = new Blob([toCsv(visible)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `possible-names-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function copyMarkdown() {
    try {
      await navigator.clipboard.writeText(toMarkdown(visible));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Your browser blocked the clipboard. Try again from the address bar's site permissions.");
    }
  }

  return (
    <div className="mx-auto max-w-[960px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-title">Possible list</h1>
          <p className="mt-1 text-detail text-muted">Names you saved after research. Notes save when you click away.</p>
        </div>
        {!!items?.length && (
          <div className="flex flex-wrap gap-2">
            <Button onClick={downloadCsv} icon={<Download aria-hidden className="size-5" />}>Export CSV</Button>
            <Button onClick={copyMarkdown} icon={copied ? <Check aria-hidden className="size-5" /> : <Copy aria-hidden className="size-5" />}>
              <span aria-live="polite">{copied ? "Copied" : "Copy as Markdown table"}</span>
            </Button>
          </div>
        )}
      </div>

      {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}

      {items === null ? (
        <Skeleton className="mt-8 h-64" />
      ) : items.length === 0 ? (
        <div className="mt-8">
          <EmptyState icon={<Bookmark className="size-8" />} title="No saved names yet" action={<LinkButton href="/generate" variant="primary">Generate names</LinkButton>}>
            Generate a list, research the ones you like, then save them here.
          </EmptyState>
        </div>
      ) : (
        <>
          <div className="mt-6 space-y-4">
            <div className="flex flex-wrap items-center gap-4">
              <span className="w-24 text-detail font-semibold">TM risk</span>
              <Segmented
                label="Filter by trademark risk"
                value={risk}
                onChange={setRisk}
                options={[{ value: "all" as RiskFilter, label: "All", count: items.length }, ...RISK_ORDER.map((r) => ({ value: r as RiskFilter, label: r, count: count((i) => i.result.trademark.risk === r) }))]}
              />
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <span className="w-24 text-detail font-semibold">.com</span>
              <Segmented
                label="Filter by .com status"
                value={com}
                onChange={setCom}
                options={[
                  { value: "all", label: "All", count: items.length },
                  { value: "free", label: "Free", count: count((i) => i.result.com.status === "free") },
                  { value: "sale", label: "For sale", count: count((i) => i.result.com.status === "sale") },
                  { value: "taken", label: "Taken", count: count((i) => i.result.com.status === "taken") },
                ]}
              />
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <span className="w-24 text-detail font-semibold">Sort</span>
              <Segmented
                label="Sort"
                value={sort}
                onChange={setSort}
                options={[
                  { value: "saved", label: "Newest saved" },
                  { value: "name", label: "Name" },
                  { value: "risk", label: "Lowest risk" },
                  { value: "price", label: "Cheapest .com" },
                ]}
              />
            </div>
          </div>
          <p className="mt-4 text-detail text-muted" aria-live="polite">Showing {visible.length} of {items.length}. Exports include only what&rsquo;s shown.</p>

          {visible.length === 0 ? (
            <div className="mt-4"><EmptyState icon={null} title="No names in this view">Choose &ldquo;All&rdquo; in the filters above.</EmptyState></div>
          ) : (
            <div className="mt-4 overflow-x-auto rounded-2xl border border-line">
              <table className="w-full min-w-[880px] text-left text-detail">
                <thead className="bg-surface text-caption font-semibold text-muted uppercase">
                  <tr>
                    <th scope="col" className="p-4">Name</th>
                    <th scope="col" className="p-4">Checks</th>
                    <th scope="col" className="p-4">.com price</th>
                    <th scope="col" className="p-4">Notes</th>
                    <th scope="col" className="p-4">Checked</th>
                    <th scope="col" className="p-4"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {visible.map((i) => {
                    const c = comPill(i.result.com);
                    const rv = rivalPill(i.result.rival);
                    return (
                      <tr key={i.key} className="align-top">
                        <td className="max-w-56 p-4">
                          <span className="text-name">{i.result.name}</span>
                          {i.meaning && <span className="block text-muted">{i.meaning}</span>}
                        </td>
                        <td className="p-4">
                          <div className="flex flex-col items-start gap-1">
                            <Pill tone={c.tone} label="Domain">{c.text}</Pill>
                            <Pill tone={riskTone(i.result.trademark.risk)} label="Trademark">{i.result.trademark.risk}</Pill>
                            <Pill tone={rv.tone} label="Rival name">{rv.text}</Pill>
                          </div>
                        </td>
                        <td className="p-4 whitespace-nowrap">{i.result.com.price !== null ? `$${i.result.com.price.toLocaleString("en-US")}` : "—"}</td>
                        <td className="p-4">
                          <label className="sr-only" htmlFor={`notes-${i.key}`}>Notes for {i.result.name}</label>
                          <textarea
                            id={`notes-${i.key}`}
                            defaultValue={i.notes}
                            rows={3}
                            onBlur={(e) => e.target.value !== i.notes && saveNotes(i.key, e.target.value)}
                            className="w-56 rounded-xl border border-line p-2 text-detail focus:border-accent focus:outline-none"
                            placeholder="Add a note"
                          />
                        </td>
                        <td className="p-4 text-muted whitespace-nowrap">{fmtDate(i.result.checked_at)}</td>
                        <td className="p-4">
                          <div className="flex flex-col gap-1">
                            <Link href={`/research/${i.researchId}`} className="inline-flex min-h-11 items-center gap-1 font-semibold text-accent-strong hover:text-accent-press">
                              <FileText aria-hidden className="size-4" /> Evidence
                            </Link>
                            <button
                              type="button"
                              onClick={() => remove(i.key)}
                              className="inline-flex min-h-11 items-center gap-1 font-semibold text-error-text hover:underline"
                            >
                              <Trash2 aria-hidden className="size-4" /> Remove<span className="sr-only"> {i.result.name}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      <Disclaimer />
    </div>
  );
}
