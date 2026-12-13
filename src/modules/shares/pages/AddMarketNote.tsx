import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Check, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { StickyActions } from "@/components/ui/StickyActions";
import { Field } from "@/components/ui/Field";
import { DateChips } from "@/components/ui/DayNav";
import { Chip } from "@/components/ui/Chip";
import { todayIsoDate } from "@/lib/utils";
import { syncEngine } from "@/lib/sync";
import { useMarketNote } from "../hooks";
import { MARKET_INDICES } from "../markets";
import type { MarketIndexKey } from "../markets";

export default function AddMarketNote() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const existing = useMarketNote(id);
  const editing = !!id;

  const [indices, setIndices] = useState<MarketIndexKey[]>([]);
  const [body, setBody] = useState("");
  const [notedAt, setNotedAt] = useState(todayIsoDate());
  const [hydrated, setHydrated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Populate fields once the row loads when editing.
  useEffect(() => {
    if (editing && existing && !hydrated) {
      setIndices(existing.indices);
      setBody(existing.body);
      setNotedAt(existing.noted_at);
      setHydrated(true);
    }
  }, [editing, existing, hydrated]);

  function toggleIndex(key: MarketIndexKey) {
    setIndices((cur) =>
      cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key],
    );
  }

  const errors = {
    indices: indices.length > 0 ? null : "Tag at least one index.",
    body: body.trim() ? null : "Write the note first.",
  };
  const valid = !errors.indices && !errors.body;
  const [attempted, setAttempted] = useState(false);
  const show = (e: string | null) => (attempted ? e : null);

  async function save() {
    if (saving) return;
    if (!valid) {
      setAttempted(true);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editing && id) {
        await syncEngine.mutations.updateMarketNote(id, {
          indices,
          body: body.trim(),
          noted_at: notedAt,
        });
      } else {
        await syncEngine.mutations.addMarketNote({
          indices,
          body: body.trim(),
          noted_at: notedAt,
        });
      }
      navigate("/shares/markets");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!id || saving) return;
    setSaving(true);
    try {
      await syncEngine.mutations.deleteMarketNote(id);
      navigate("/shares/markets");
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <div className="pb-40">
      <PageHeader back="/shares/markets" title={editing ? "Edit note" : "Add market note"} />

      <div className="space-y-5 px-4 pt-2">
        <Field label="Indices" as="div" error={show(errors.indices)}>
          <div className="flex flex-wrap gap-2">
            {MARKET_INDICES.map((idx) => (
              <Chip key={idx.key} active={indices.includes(idx.key)} onClick={() => toggleIndex(idx.key)}>
                {idx.label}
              </Chip>
            ))}
          </div>
        </Field>

        <Field label="Date" as="div">
          <DateChips value={notedAt} onChange={setNotedAt} max={todayIsoDate()} />
        </Field>

        <Field label="Note" error={show(errors.body)}>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="What you're seeing in the markets…"
            rows={6}
            className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-base text-text placeholder:text-muted outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
        </Field>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn">
            {error}
          </div>
        )}
      </div>

      <StickyActions>
        {editing && (
          <Button variant="secondary" size="lg" className="text-warn" onClick={remove} disabled={saving} aria-label="Delete note">
            <Trash2 className="h-5 w-5" />
          </Button>
        )}
        <Button onClick={save} size="lg" className="flex-1" disabled={saving}>
          {saving ? (
            "Saving…"
          ) : (
            <>
              <Check className="mr-2 h-5 w-5" /> {editing ? "Save changes" : "Add note"}
            </>
          )}
        </Button>
      </StickyActions>
    </div>
  );
}
