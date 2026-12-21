"use client";

import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, Card, ErrorNote, Pill, Skeleton } from "@/components/ui";
import type { BannedText, Rules } from "@/lib/rules";

type Settings = { businessContext: string; modelGenerate: string; modelResearch: string; maxNamesPerRun: number };
type Snapshot = {
  settings: Settings;
  defaults: Settings;
  rules: Rules;
  keys: { anthropic: string; godaddy: string };
  godaddyStatus: { state: "ok" | "denied" | "error" | "unknown"; message: string; at: string | null };
  mock: { ai: boolean; domains: boolean };
};

const field = "w-full rounded-xl border border-line px-4 py-2 text-body focus:border-accent focus:outline-none";

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <Card className="space-y-4">
      <div>
        <h2 className="text-section">{title}</h2>
        {hint && <p className="text-detail text-muted">{hint}</p>}
      </div>
      {children}
    </Card>
  );
}

function SaveRow({ onSave, saving, saved }: { onSave: () => void; saving: boolean; saved: boolean }) {
  return (
    <div className="flex items-center gap-4">
      <Button variant="primary" loading={saving} onClick={onSave}>Save changes</Button>
      {saved && <span className="text-detail text-ok" role="status">Saved</span>}
    </div>
  );
}

function BannedEditor({ label, items, onChange }: { label: string; items: BannedText[]; onChange: (v: BannedText[]) => void }) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-name">{label}</legend>
      {items.map((b, i) => (
        <div key={i} className="grid grid-cols-[9rem_1fr_auto] gap-2">
          <input aria-label={`${label} text ${i + 1}`} className={field} value={b.text} onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
          <input aria-label={`${label} reason ${i + 1}`} className={field} value={b.reason} onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, reason: e.target.value } : x)))} />
          <button type="button" aria-label={`Remove ${b.text || "row"}`} onClick={() => onChange(items.filter((_, j) => j !== i))} className="grid min-h-11 min-w-11 place-items-center rounded-xl text-muted hover:bg-surface hover:text-error-text">
            <Trash2 aria-hidden className="size-5" />
          </button>
        </div>
      ))}
      <Button variant="ghost" icon={<Plus aria-hidden className="size-5" />} onClick={() => onChange([...items, { text: "", reason: "" }])}>Add</Button>
    </fieldset>
  );
}

const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

export default function SettingsPage() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [rules, setRules] = useState<Rules | null>(null);
  const [conflicts, setConflicts] = useState("");
  const [ruledOut, setRuledOut] = useState("");
  const [saving, setSaving] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [test, setTest] = useState<{ ok: boolean; message: string } | null>(null);
  const [testing, setTesting] = useState(false);

  const apply = (s: Snapshot) => {
    setSnap(s);
    setSettings(s.settings);
    setRules(s.rules);
    setConflicts(s.rules.conflicts.join("\n"));
    setRuledOut(s.rules.ruledOut.join("\n"));
  };

  useEffect(() => {
    fetch("/api/settings").then((r) => r.json()).then(apply).catch(() => setError("Couldn't load settings."));
  }, []);

  async function save(section: string, payload: unknown) {
    setSaving(section);
    setSaved(null);
    setError(null);
    try {
      const res = await fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't save");
      apply(data);
      setSaved(section);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(null);
    }
  }

  async function testGoDaddy() {
    setTesting(true);
    setTest(null);
    try {
      const res = await fetch("/api/settings/godaddy-test", { method: "POST" });
      setTest(await res.json());
      const s = await fetch("/api/settings").then((r) => r.json());
      setSnap(s);
    } catch {
      setTest({ ok: false, message: "Couldn't reach the app server." });
    } finally {
      setTesting(false);
    }
  }

  if (!snap || !settings || !rules) {
    return (
      <div className="mx-auto max-w-[800px] space-y-4">
        <h1 className="text-title">Settings</h1>
        {error ? <ErrorNote>{error}</ErrorNote> : <><Skeleton className="h-40" /><Skeleton className="h-64" /></>}
      </div>
    );
  }

  const gs = snap.godaddyStatus;

  return (
    <div className="mx-auto max-w-[800px] space-y-6">
      <h1 className="text-title">Settings</h1>
      {error && <ErrorNote>{error}</ErrorNote>}

      <Section title="API keys" hint="Keys are set as environment variables on the server (.env.local when running locally, or Vercel’s settings) and are never shown or sent to the browser.">
        <dl className="grid grid-cols-[max-content_1fr] items-center gap-x-6 gap-y-2 text-detail">
          <dt className="font-semibold">Anthropic</dt>
          <dd><Pill tone={snap.keys.anthropic === "set" ? "ok" : "bad"}>{snap.keys.anthropic}</Pill></dd>
          <dt className="font-semibold">GoDaddy</dt>
          <dd><Pill tone={snap.keys.godaddy === "not set" ? "neutral" : "ok"}>{snap.keys.godaddy}</Pill></dd>
          {(snap.mock.ai || snap.mock.domains) && (
            <>
              <dt className="font-semibold">Dry run</dt>
              <dd><Pill tone="warn">{[snap.mock.ai && "MOCK_AI", snap.mock.domains && "MOCK_DOMAINS"].filter(Boolean).join(" + ")} on: fixture data, no API calls</Pill></dd>
            </>
          )}
        </dl>
        <div className="space-y-2 border-t border-line pt-4">
          {gs.state === "denied" && <ErrorNote>GoDaddy key works but this account can&rsquo;t use availability checks. Names are checked with RDAP only.</ErrorNote>}
          {gs.state === "error" && <p className="text-detail text-warn">Last GoDaddy call failed: {gs.message}</p>}
          <div className="flex flex-wrap items-center gap-4">
            <Button loading={testing} onClick={testGoDaddy} disabled={snap.keys.godaddy === "not set"}>Test GoDaddy connection</Button>
            {test && <span role="status" className={test.ok ? "text-detail text-ok" : "text-detail text-error-text"}>{test.message}</span>}
          </div>
        </div>
      </Section>

      <Section title="Business context" hint="Sent to both the generator and the researcher.">
        <label htmlFor="ctx" className="sr-only">Business context</label>
        <textarea id="ctx" rows={7} className={field} value={settings.businessContext} onChange={(e) => setSettings({ ...settings, businessContext: e.target.value })} />
        <div className="flex flex-wrap items-center gap-4">
          <SaveRow saving={saving === "ctx"} saved={saved === "ctx"} onSave={() => save("ctx", { settings: { businessContext: settings.businessContext } })} />
          <Button variant="ghost" onClick={() => setSettings({ ...settings, businessContext: snap.defaults.businessContext })}>Reset to default</Button>
        </div>
      </Section>

      <Section title="Models and limits">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-name">Generation model</span>
            <input className={`${field} mt-2`} value={settings.modelGenerate} onChange={(e) => setSettings({ ...settings, modelGenerate: e.target.value })} />
          </label>
          <label className="block">
            <span className="text-name">Research model</span>
            <input className={`${field} mt-2`} value={settings.modelResearch} onChange={(e) => setSettings({ ...settings, modelResearch: e.target.value })} />
          </label>
          <label className="block">
            <span className="text-name">Max names per research run</span>
            <input type="number" min={1} max={30} className={`${field} mt-2`} value={settings.maxNamesPerRun} onChange={(e) => setSettings({ ...settings, maxNamesPerRun: Number(e.target.value) })} />
          </label>
        </div>
        <SaveRow saving={saving === "models"} saved={saved === "models"} onSave={() => save("models", { settings: { modelGenerate: settings.modelGenerate, modelResearch: settings.modelResearch, maxNamesPerRun: settings.maxNamesPerRun } })} />
      </Section>

      <Section title="Naming rules" hint="Shared by everyone using Name Lab. The generator is told these rules, and every name is checked against them in code.">
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block">
            <span className="text-name">Fewest letters</span>
            <input type="number" min={1} className={`${field} mt-2`} value={rules.minLetters} onChange={(e) => setRules({ ...rules, minLetters: Number(e.target.value) })} />
          </label>
          <label className="block">
            <span className="text-name">Most letters</span>
            <input type="number" min={1} className={`${field} mt-2`} value={rules.maxLetters} onChange={(e) => setRules({ ...rules, maxLetters: Number(e.target.value) })} />
          </label>
          <label className="block">
            <span className="text-name">Conflict distance</span>
            <input type="number" min={0} max={3} className={`${field} mt-2`} value={rules.conflictDistance} onChange={(e) => setRules({ ...rules, conflictDistance: Number(e.target.value) })} />
          </label>
        </div>
        <BannedEditor label="Never contains" items={rules.bannedSubstrings} onChange={(bannedSubstrings) => setRules({ ...rules, bannedSubstrings })} />
        <BannedEditor label="Never starts or ends with" items={rules.bannedStartOrEnd} onChange={(bannedStartOrEnd) => setRules({ ...rules, bannedStartOrEnd })} />
        <BannedEditor label="Never ends with" items={rules.bannedEndings} onChange={(bannedEndings) => setRules({ ...rules, bannedEndings })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-name">Known conflicts</span>
            <span className="block text-detail text-muted">One per line. Names within the conflict distance are removed.</span>
            <textarea rows={8} className={`${field} mt-2`} value={conflicts} onChange={(e) => setConflicts(e.target.value)} />
          </label>
          <label className="block">
            <span className="text-name">Ruled out</span>
            <span className="block text-detail text-muted">One per line. Exact matches are removed.</span>
            <textarea rows={8} className={`${field} mt-2`} value={ruledOut} onChange={(e) => setRuledOut(e.target.value)} />
          </label>
        </div>
        <SaveRow saving={saving === "rules"} saved={saved === "rules"} onSave={() => save("rules", { rules: { ...rules, conflicts: lines(conflicts), ruledOut: lines(ruledOut) } })} />
      </Section>
    </div>
  );
}
