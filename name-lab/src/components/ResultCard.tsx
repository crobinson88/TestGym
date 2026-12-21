"use client";

import { BookmarkCheck, BookmarkPlus, Building2, ExternalLink, RefreshCw, X } from "lucide-react";
import { useState } from "react";
import type { ResearchRow } from "@/lib/types";
import { comPill, fmtDate, linkedinSearch, registerLinks, rivalPill, riskTone, stageText, usageLine } from "@/lib/view";
import { Button, Card, cx, ErrorNote, Pill, Segmented } from "./ui";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const Ext = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 break-all text-accent-strong underline underline-offset-2 hover:text-accent-press">
    {children}
    <ExternalLink aria-hidden className="size-3.5 shrink-0" />
    <span className="sr-only">(opens in a new tab)</span>
  </a>
);

function Progress({ row }: { row: ResearchRow }) {
  const p = row.progress;
  const items = [
    [".com", p.com],
    ["Companies", p.companies],
    ["LinkedIn", p.linkedin],
    ["Trademark", p.trademark],
  ] as const;
  return (
    <p className="text-detail text-muted" aria-live="polite">
      {items.map(([label, st], i) => (
        <span key={label}>
          {i > 0 && " · "}
          <span className={cx(st === "done" && "text-ok", st === "running" && "text-accent-press font-semibold", st === "error" && "text-error-text")}>
            {label} {stageText(st)}
          </span>
        </span>
      ))}
    </p>
  );
}

export function ResultCard({ row, onChange, evidenceOpen = false }: {
  row: ResearchRow;
  onChange: (row: ResearchRow | null) => void;
  evidenceOpen?: boolean;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const r = row.result;

  async function call(kind: string, url: string, init: RequestInit) {
    setBusy(kind);
    setErr(null);
    try {
      const res = await fetch(url, { headers: { "Content-Type": "application/json" }, ...init });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      return data;
    } catch (e) {
      setErr((e as Error).message);
      return null;
    } finally {
      setBusy(null);
    }
  }

  const save = async () => {
    if (await call("save", "/api/possible", { method: "POST", body: JSON.stringify({ researchId: row.id }) })) {
      onChange({ ...row, saved: true });
      window.dispatchEvent(new Event("namelab:possible"));
    }
  };
  const rerun = async () => {
    const d = await call("rerun", `/api/research/${row.id}/rerun`, { method: "POST" });
    if (d) onChange(d.row);
  };
  const dismiss = async () => {
    if (await call("dismiss", `/api/research/${row.id}`, { method: "PATCH", body: JSON.stringify({ dismissed: true }) })) onChange(null);
  };
  const setLinkedIn = async (linkedin: string) => {
    const d = await call("linkedin", `/api/research/${row.id}`, { method: "PATCH", body: JSON.stringify({ linkedin }) });
    if (d) onChange(d.row);
  };

  const running = row.status === "queued" || row.status === "running";
  const com = r ? comPill(r.com) : null;
  const rival = r ? rivalPill(r.rival) : null;
  const usage = usageLine(row.usage);

  return (
    <Card id={`r-${row.id}`} className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-section">{row.name}</h3>
          {running ? <Progress row={row} /> : r && <p className="text-caption text-muted">Checked {fmtDate(r.checked_at)}</p>}
        </div>
        {r && com && rival && (
          <div className="flex flex-wrap gap-2">
            <Pill tone={com.tone} label="Domain">{com.text}</Pill>
            <Pill tone={riskTone(r.trademark.risk)} label="Trademark">{r.trademark.risk}</Pill>
            <Pill tone={rival.tone} label="Rival name">{rival.text}</Pill>
          </div>
        )}
      </div>

      {row.status === "queued" && <p className="text-detail text-muted">Waiting for a free slot (3 names run at a time).</p>}
      {row.status === "error" && <ErrorNote>{row.error ?? "Research failed."}</ErrorNote>}

      {r && (
        <>
          <p className="text-body">{r.summary}</p>

          <div className="flex flex-wrap items-center gap-4 rounded-xl bg-surface p-4">
            <div className="flex flex-col gap-1">
              <span className="text-detail font-semibold">LinkedIn</span>
              <span className="text-caption text-muted">
                {r.linkedin.found.length ? `${r.linkedin.found.length} page${r.linkedin.found.length > 1 ? "s" : ""} found by search` : "No pages found by search"}
              </span>
            </div>
            <a
              href={linkedinSearch(r.name)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-white px-4 text-detail font-semibold hover:bg-surface"
            >
              <Building2 aria-hidden className="size-4" /> Check on LinkedIn<span className="sr-only">(opens in a new tab)</span>
            </a>
            <Segmented
              label="LinkedIn result, set by hand"
              value={row.linkedinManual}
              onChange={setLinkedIn}
              options={[
                { value: "free", label: "Free" },
                { value: "taken", label: "Taken" },
                { value: "not_checked", label: "Not checked" },
              ]}
            />
          </div>

          <details open={evidenceOpen} className="group rounded-xl border border-line">
            <summary className="flex min-h-11 cursor-pointer items-center px-4 text-detail font-semibold select-none">
              Evidence
              <span className="ml-2 font-normal text-muted">
                ({plural(r.similar.length, "similar company", "similar companies")} · {plural(r.trademark.marks.length, "mark", "marks")}{r.unverified.length ? ` · ${r.unverified.length} not verified` : ""})
              </span>
            </summary>
            <div className="space-y-6 border-t border-line p-4 text-detail">
              <section>
                <h4 className="text-name">.com</h4>
                <dl className="mt-2 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1">
                  <dt className="text-muted">Status</dt><dd>{r.com.label}</dd>
                  {r.com.registrar && (<><dt className="text-muted">Registrar</dt><dd>{r.com.registrar}</dd></>)}
                  {r.com.created && (<><dt className="text-muted">Created</dt><dd>{r.com.created.slice(0, 10)}</dd></>)}
                  {r.com.nameservers.length > 0 && (<><dt className="text-muted">Nameservers</dt><dd className="break-all">{r.com.nameservers.join(", ")}</dd></>)}
                  {r.com.godaddy && (
                    <>
                      <dt className="text-muted">GoDaddy</dt>
                      <dd>
                        {r.com.godaddy.available ? "Available" : "Not available"}
                        {r.com.godaddy.price !== null && ` · $${r.com.godaddy.price.toFixed(2)}/yr`} · checked {fmtDate(r.com.godaddy.checkedAt)}
                      </dd>
                    </>
                  )}
                  {r.com.note && (<><dt className="text-muted">Note</dt><dd>{r.com.note}</dd></>)}
                  {r.com.listingUrl && (<><dt className="text-muted">Listing</dt><dd><Ext href={r.com.listingUrl}>{r.com.listingUrl}</Ext></dd></>)}
                  <dt className="text-muted">Sources</dt>
                  <dd className="space-y-1">
                    {r.com.sources.map((s) => (s.startsWith("http") && !s.includes(" ") ? <div key={s}><Ext href={s}>{s}</Ext></div> : <div key={s}>{s}</div>))}
                  </dd>
                </dl>
              </section>

              <section>
                <h4 className="text-name">Similar companies</h4>
                {r.similar.length === 0 ? (
                  <p className="mt-1 text-muted">None found.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {r.similar.map((c) => (
                      <li key={c.url + c.name}>
                        <span className="font-semibold">{c.name}</span>
                        <span className="text-muted"> · {[c.country, c.sector, c.size].filter(Boolean).join(" · ") || "details unknown"}</span>
                        {c.note && <span className="block text-muted">{c.note}</span>}
                        <Ext href={c.url}>{c.url}</Ext>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section>
                <h4 className="text-name">LinkedIn search results</h4>
                {r.linkedin.found.length === 0 ? (
                  <p className="mt-1 text-muted">No company pages showed up in search. Use Check on LinkedIn to look directly.</p>
                ) : (
                  <ul className="mt-2 space-y-1">
                    {r.linkedin.found.map((l) => <li key={l.url}>{l.name} · <Ext href={l.url}>{l.url}</Ext></li>)}
                  </ul>
                )}
              </section>

              <section>
                <h4 className="text-name">Trademarks · risk {r.trademark.risk}</h4>
                <p className="mt-1">{r.trademark.reason}</p>
                {r.trademark.marks.length > 0 && (
                  <ul className="mt-2 space-y-2">
                    {r.trademark.marks.map((m) => (
                      <li key={m.url + m.mark}>
                        <span className="font-semibold">{m.mark}</span>
                        <span className="text-muted">
                          {" · "}
                          {[m.office, m.number && `No. ${m.number}`, m.classes.length && `cl. ${m.classes.join("/")}`, m.status, m.owner].filter(Boolean).join(" · ")}
                        </span>
                        <div><Ext href={m.url}>{m.url}</Ext></div>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="sr-only">Search the official registers for {r.name}:</span>
                  {registerLinks(r.name).map((l) => (
                    <a key={l.label} href={l.href} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 rounded-full border border-line px-4 font-semibold hover:bg-surface">
                      {l.label} <ExternalLink aria-hidden className="size-3.5" /><span className="sr-only">(opens in a new tab)</span>
                    </a>
                  ))}
                </div>
              </section>

              {r.unverified.length > 0 && (
                <section>
                  <h4 className="text-name">Not verified</h4>
                  <ul className="mt-1 list-disc space-y-1 pl-6 text-muted">
                    {r.unverified.map((u) => <li key={u}>{u}</li>)}
                  </ul>
                </section>
              )}
            </div>
          </details>
        </>
      )}

      {err && <ErrorNote>{err}</ErrorNote>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {r && (row.saved ? (
            <span role="status" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-ok-soft px-4 text-detail font-semibold text-ok">
              <BookmarkCheck aria-hidden className="size-5" /> Saved to Possible list
            </span>
          ) : (
            <Button variant="primary" loading={busy === "save"} onClick={save} icon={<BookmarkPlus aria-hidden className="size-5" />}>Save to Possible list</Button>
          ))}
          {!running && <Button loading={busy === "rerun"} onClick={rerun} icon={<RefreshCw aria-hidden className="size-5" />}>Re-run</Button>}
          {!running && <Button variant="ghost" loading={busy === "dismiss"} onClick={dismiss} icon={<X aria-hidden className="size-5" />}>Dismiss</Button>}
        </div>
        {usage && <p className="text-caption text-muted">{usage}</p>}
      </div>
    </Card>
  );
}
