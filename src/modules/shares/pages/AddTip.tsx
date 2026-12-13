import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Check, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PageHeader } from "@/components/ui/PageHeader";
import { StickyActions } from "@/components/ui/StickyActions";
import { Field } from "@/components/ui/Field";
import { DateChips } from "@/components/ui/DayNav";
import { syncEngine } from "@/lib/sync";
import { todayIsoDate } from "@/lib/utils";
import { useTip } from "../hooks";

export default function AddTip() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const existing = useTip(id);
  const editing = !!id;

  const [ticker, setTicker] = useState("");
  const [tippedBy, setTippedBy] = useState("");
  const [note, setNote] = useState("");
  const [receivedAt, setReceivedAt] = useState(todayIsoDate());
  const [hydrated, setHydrated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Populate fields once the row loads when editing.
  useEffect(() => {
    if (editing && existing && !hydrated) {
      setTicker(existing.ticker);
      setTippedBy(existing.tipped_by);
      setNote(existing.note ?? "");
      setReceivedAt(existing.received_at);
      setHydrated(true);
    }
  }, [editing, existing, hydrated]);

  const errors = {
    ticker: ticker.trim() ? null : "Enter the ticker they flagged.",
    tippedBy: tippedBy.trim() ? null : "Who tipped it? A first name is fine.",
  };
  const valid = !errors.ticker && !errors.tippedBy;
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
        await syncEngine.mutations.updateTip(id, {
          ticker: ticker.trim(),
          tipped_by: tippedBy.trim(),
          note: note.trim() || null,
          received_at: receivedAt,
        });
      } else {
        await syncEngine.mutations.addTip({
          ticker: ticker.trim(),
          tipped_by: tippedBy.trim(),
          note: note.trim() || null,
          received_at: receivedAt,
        });
      }
      navigate("/shares/tips");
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
      await syncEngine.mutations.deleteTip(id);
      navigate("/shares/tips");
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <div className="pb-40">
      <PageHeader back="/shares/tips" title={editing ? "Edit tip" : "Add tip"} />

      <div className="space-y-5 px-4 pt-2">
        <Field label="Ticker" error={show(errors.ticker)}>
          <Input
            value={ticker}
            onChange={(e) => setTicker(e.target.value.toUpperCase())}
            placeholder="AAPL"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
          />
        </Field>

        <Field label="Tipped by" error={show(errors.tippedBy)}>
          <Input
            value={tippedBy}
            onChange={(e) => setTippedBy(e.target.value)}
            placeholder="Who sent it?"
          />
        </Field>

        <Field label="Received" as="div">
          <DateChips value={receivedAt} onChange={setReceivedAt} max={todayIsoDate()} label="Received" />
        </Field>

        <Field label="Note">
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Why they like it, what to look at…"
            rows={4}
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
          <Button variant="secondary" size="lg" className="text-warn" onClick={remove} disabled={saving} aria-label="Delete tip">
            <Trash2 className="h-5 w-5" />
          </Button>
        )}
        <Button onClick={save} size="lg" className="flex-1" disabled={saving}>
          {saving ? (
            "Saving…"
          ) : (
            <>
              <Check className="mr-2 h-5 w-5" /> {editing ? "Save changes" : "Add tip"}
            </>
          )}
        </Button>
      </StickyActions>
    </div>
  );
}
