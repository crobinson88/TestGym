"use client";

import { ArrowRight, Info, RotateCcw, Sparkles, Wand2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChipInput } from "@/components/ChipInput";
import { Button, Card, Chip, cx, EmptyState, ErrorNote, Pill, Segmented, Skeleton, StepIndicator } from "@/components/ui";
import type { Removed } from "@/lib/rules";
import type { DomainCheck } from "@/lib/types";
import { comPill } from "@/lib/view";

type Style = "invented" | "compounds" | "both";
type Filter = "all" | "free" | "sale" | "taken";
type Sort = "best" | "az" | "za";
type NameCard = { name: string; meaning: string; com?: DomainCheck };

type State = {
  themes: string[];
  words: string[];
  suffixes: string[];
  style: Style;
  allowResearched: boolean;
  cards: NameCard[];
  ticked: string[];
  removed: Removed[];
  filter: Filter;
  sort: Sort;
};

const KEY = "namelab:generate:v1";
const SUFFIXES = ["Nav", "Lytics", "Sight", "Map", "Logic", "Edge", "Score", "Labs", "Genius", "Ology", "Brain", "Lore", "Loom"];
const INITIAL: State = {
  themes: [],
  words: [],
  suffixes: [],
  style: "both",
  allowResearched: false,
  cards: [],
  ticked: [],
  removed: [],
  filter: "all",
  sort: "best",
};

export default function GeneratePage() {
  const router = useRouter();
  const [s, setS] = useState<State>(INITIAL);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState<"new" | "more" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [maxPerRun, setMaxPerRun] = useState(10);
  const [starting, setStarting] = useState(false);
  const [showRemoved, setShowRemoved] = useState(false);
  const inFlight = useRef(new Set<string>());

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setS({ ...INITIAL, ...JSON.parse(raw) });
    } catch {}
    setLoaded(true);
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => d.settings?.maxNamesPerRun && setMaxPerRun(d.settings.maxNamesPerRun))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(KEY, JSON.stringify(s));
  }, [s, loaded]);

  const patch = useCallback((p: Partial<State>) => setS((prev) => ({ ...prev, ...p })), []);

  useEffect(() => {
    if (!loaded) return;
    const todo = s.cards.filter((c) => !c.com && !inFlight.current.has(c.name)).map((c) => c.name);
    if (!todo.length) return;
    todo.forEach((n) => inFlight.current.add(n));
    const chunks: string[][] = [];
    for (let i = 0; i < todo.length; i += 5) chunks.push(todo.slice(i, i + 5));
    const worker = async () => {
      for (let chunk = chunks.shift(); chunk; chunk = chunks.shift()) {
        try {
          const res = await fetch("/api/domains", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ names: chunk }),
          });
          const data = await res.json();
          const results: Record<string, DomainCheck> = data.results ?? {};
          setS((prev) => ({ ...prev, cards: prev.cards.map((c) => (results[c.name] ? { ...c, com: results[c.name] } : c)) }));
        } catch {
          const failed: DomainCheck = {
            status: "error", label: "Check failed", price: null, currency: "USD", registrar: null,
            created: null, nameservers: [], sources: [], godaddy: null,
          };
          setS((prev) => ({ ...prev, cards: prev.cards.map((c) => (chunk!.includes(c.name) ? { ...c, com: failed } : c)) }));
        } finally {
          chunk.forEach((n) => inFlight.current.delete(n));
        }
      }
    };
    void Promise.all([worker(), worker()]);
  }, [s.cards, loaded]);

  async function generate(mode: "new" | "more") {
    setBusy(mode);
    setError(null);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          themes: s.themes,
          words: s.words,
          suffixes: s.suffixes,
          style: s.style,
          allowResearched: s.allowResearched,
          exclude: mode === "more" ? s.cards.map((c) => c.name) : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Generation failed");
      const fresh: NameCard[] = data.names;
      setS((prev) => ({
        ...prev,
        cards: mode === "more" ? [...prev.cards, ...fresh.filter((f) => !prev.cards.some((c) => c.name === f.name))] : fresh,
        ticked: mode === "more" ? prev.ticked : [],
        removed: data.removed,
      }));
      if (fresh.length < 30) setError(`Only ${fresh.length} names passed the rules this time. Try broader themes, or generate more.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  function startAgain() {
    setS((prev) => ({ ...INITIAL, themes: prev.themes, words: prev.words, suffixes: prev.suffixes, style: prev.style, filter: prev.filter, sort: prev.sort }));
    setError(null);
  }

  const toggle = (name: string) =>
    setS((prev) => ({ ...prev, ticked: prev.ticked.includes(name) ? prev.ticked.filter((t) => t !== name) : [...prev.ticked, name] }));

  const counts = useMemo(() => {
    const c = { all: s.cards.length, free: 0, sale: 0, taken: 0 };
    for (const card of s.cards) if (card.com && card.com.status !== "error") c[card.com.status]++;
    return c;
  }, [s.cards]);

  const visible = useMemo(() => {
    const list = s.cards.filter((c) => s.filter === "all" || c.com?.status === s.filter);
    if (s.sort === "best") return list;
    const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
    return s.sort === "za" ? sorted.reverse() : sorted;
  }, [s.cards, s.filter, s.sort]);

  async function research() {
    setStarting(true);
    setError(null);
    try {
      const res = await fetch("/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ names: s.ticked }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't start research");
      router.push("/research");
    } catch (e) {
      setError((e as Error).message);
      setStarting(false);
    }
  }

  const sortLabel = { best: "Best first", az: "A to Z", za: "Z to A" }[s.sort];
  const over = s.ticked.length - maxPerRun;
  const hasCards = s.cards.length > 0;

  return (
    <div className="mx-auto max-w-[960px]">
      <StepIndicator step={1} />
      <h1 className="text-title">Generate names</h1>
      <p className="mt-1 text-detail text-muted">Every name already passes the naming rules. Tick the ones you like, then research them.</p>

      <Card className="mt-6 space-y-6">
        <div className="grid gap-6 md:grid-cols-2">
          <ChipInput label="Themes" hint="Type a theme and press Enter." values={s.themes} onChange={(themes) => patch({ themes })} placeholder="thread, weave, lore, Savoy" />
          <ChipInput label="Words to include" hint="Specific words to build on." values={s.words} onChange={(words) => patch({ words })} placeholder="Flow, Lane, Fox" />
        </div>
        <div>
          <p className="text-name" id="suffix-label">Suffixes <span className="text-detail font-normal text-muted">(optional)</span></p>
          <div role="group" aria-labelledby="suffix-label" className="mt-2 flex flex-wrap gap-2">
            {SUFFIXES.map((x) => (
              <Chip
                key={x}
                selected={s.suffixes.includes(x)}
                onClick={() => patch({ suffixes: s.suffixes.includes(x) ? s.suffixes.filter((y) => y !== x) : [...s.suffixes, x] })}
              >
                {x}
              </Chip>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-name">Style</p>
            <div className="mt-2">
              <Segmented
                label="Style"
                value={s.style}
                onChange={(style) => patch({ style })}
                options={[
                  { value: "invented", label: "Invented words" },
                  { value: "compounds", label: "Real-word compounds" },
                  { value: "both", label: "Both" },
                ]}
              />
            </div>
          </div>
          <label className="flex min-h-11 items-center gap-2 text-detail">
            <input type="checkbox" className="size-5 accent-accent-strong" checked={s.allowResearched} onChange={(e) => patch({ allowResearched: e.target.checked })} />
            Allow names already researched
          </label>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-line pt-6">
          {hasCards ? (
            <>
              <Button variant="primary" icon={<Sparkles aria-hidden className="size-5" />} loading={busy === "more"} disabled={!!busy} onClick={() => generate("more")}>
                Generate 30 more
              </Button>
              <Button icon={<RotateCcw aria-hidden className="size-5" />} disabled={!!busy} onClick={startAgain}>
                Start again
              </Button>
            </>
          ) : (
            <Button variant="primary" icon={<Wand2 aria-hidden className="size-5" />} loading={busy === "new"} disabled={!!busy} onClick={() => generate("new")}>
              Generate 30
            </Button>
          )}
        </div>
      </Card>

      {error && <div className="mt-6"><ErrorNote>{error}</ErrorNote></div>}

      {hasCards && (
        <section aria-label="Names" className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <Segmented
              label="Filter by .com status"
              value={s.filter}
              onChange={(filter) => patch({ filter })}
              options={[
                { value: "all", label: "All", count: counts.all },
                { value: "free", label: "Free", count: counts.free },
                { value: "sale", label: "For sale", count: counts.sale },
                { value: "taken", label: "Taken", count: counts.taken },
              ]}
            />
            <Segmented
              label="Sort"
              value={s.sort}
              onChange={(sort) => patch({ sort })}
              options={[
                { value: "best", label: "Best first" },
                { value: "az", label: "A to Z" },
                { value: "za", label: "Z to A" },
              ]}
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-detail text-muted">
            <p aria-live="polite">Showing {visible.length} of {s.cards.length} · {sortLabel}</p>
            {s.removed.length > 0 && (
              <div className="relative" onMouseEnter={() => setShowRemoved(true)} onMouseLeave={() => setShowRemoved(false)}>
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center gap-1 underline decoration-dotted underline-offset-4 hover:text-ink"
                  aria-expanded={showRemoved}
                  aria-controls="removed-list"
                  onClick={() => setShowRemoved((v) => !v)}
                >
                  <Info aria-hidden className="size-4" />
                  {s.removed.length} removed by the rules
                </button>
                {showRemoved && (
                  <div id="removed-list" className="absolute left-0 z-20 mt-1 max-h-80 w-80 overflow-y-auto rounded-2xl border border-line bg-white p-4 shadow-lg">
                    <ul className="space-y-2">
                      {s.removed.map((r) => (
                        <li key={r.name}>
                          <span className="text-detail font-semibold text-ink">{r.name}</span>
                          <span className="block text-caption text-muted">{r.reasons.join("; ")}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          {visible.length === 0 ? (
            <div className="mt-6">
              <EmptyState icon={<Info className="size-8" />} title="No names in this view">
                Choose &ldquo;All&rdquo; or generate 30 more.
              </EmptyState>
            </div>
          ) : (
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visible.map((c) => {
                const pill = comPill(c.com);
                const checked = s.ticked.includes(c.name);
                return (
                  <li key={c.name}>
                    <label
                      className={cx(
                        "flex h-full cursor-pointer gap-4 rounded-2xl border p-4 transition-colors duration-150",
                        checked ? "border-accent bg-accent-soft/50" : "border-line hover:border-gray-300",
                      )}
                    >
                      <input type="checkbox" checked={checked} onChange={() => toggle(c.name)} className="mt-1 size-5 shrink-0 accent-accent-strong" />
                      <span className="flex min-w-0 flex-1 flex-col gap-2">
                        <span className="text-name">{c.name}</span>
                        <span className="text-detail text-muted">{c.meaning}</span>
                        <span className="mt-auto pt-1" title={c.com?.note}>
                          <Pill tone={pill.tone} label=".com">{pill.text}</Pill>
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
              {busy === "more" && Array.from({ length: 6 }, (_, i) => <li key={`sk${i}`}><Skeleton className="h-32" /></li>)}
            </ul>
          )}
        </section>
      )}

      {!hasCards && busy === "new" && (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Generating names">
          {Array.from({ length: 9 }, (_, i) => <li key={i}><Skeleton className="h-32" /></li>)}
        </ul>
      )}

      {!hasCards && !busy && (
        <div className="mt-8">
          <EmptyState icon={<Wand2 className="size-8" />} title="No names yet">
            Add a few themes or words above, then choose Generate 30. You&rsquo;ll get 30 names that already pass the naming rules.
          </EmptyState>
        </div>
      )}

      {hasCards && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-[960px] flex-wrap items-center justify-between gap-2 px-4 py-4">
            <div>
              <p className="text-name" aria-live="polite">{s.ticked.length} selected</p>
              {over > 0 && <p className="text-detail text-error-text">Research takes up to {maxPerRun} names per run. Untick {over}.</p>}
            </div>
            <div className="flex gap-2">
              {s.ticked.length > 0 && <Button variant="ghost" onClick={() => patch({ ticked: [] })}>Clear</Button>}
              <Button
                variant="primary"
                disabled={s.ticked.length === 0 || over > 0}
                loading={starting}
                onClick={research}
              >
                Research selected <ArrowRight aria-hidden className="size-5" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
