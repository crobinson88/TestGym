import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Check, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PageHeader } from "@/components/ui/PageHeader";
import { StickyActions } from "@/components/ui/StickyActions";
import { Field } from "@/components/ui/Field";
import { useAuth } from "@/lib/auth";
import { syncEngine } from "@/lib/sync";
import { useReadingItem } from "../hooks";
import { fetchUrlTitle } from "../title";

export default function AddReadingItem() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const existing = useReadingItem(id);
  const editing = !!id;
  const { session } = useAuth();
  const token = session?.access_token;

  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fetchingTitle, setFetchingTitle] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastFetched = useRef<string | null>(null);

  // Populate fields once the row loads when editing.
  useEffect(() => {
    if (editing && existing && !hydrated) {
      setUrl(existing.url);
      setTitle(existing.title);
      setDescription(existing.description ?? "");
      setHydrated(true);
    }
  }, [editing, existing, hydrated]);

  // Autopopulate the title from the pasted URL. Debounced; only fills an empty
  // title so it never clobbers what the user typed, and skips while editing an
  // existing row (which already has a title).
  useEffect(() => {
    const trimmed = url.trim();
    if (!token || !trimmed || title.trim()) return;
    let valid = false;
    try {
      const u = new URL(trimmed);
      valid = u.protocol === "http:" || u.protocol === "https:";
    } catch {
      valid = false;
    }
    if (!valid || lastFetched.current === trimmed) return;

    const handle = setTimeout(async () => {
      lastFetched.current = trimmed;
      setFetchingTitle(true);
      try {
        const fetched = await fetchUrlTitle(trimmed, token);
        if (fetched) setTitle((cur) => (cur.trim() ? cur : fetched));
      } catch {
        // Best-effort; leave the field for manual entry.
      } finally {
        setFetchingTitle(false);
      }
    }, 600);
    return () => clearTimeout(handle);
  }, [url, title, token]);

  const errors = {
    url: url.trim() ? null : "Paste the link to the article or podcast.",
    title: title.trim() ? null : "Give it a title so you'll recognise it later.",
  };
  const valid = !errors.url && !errors.title;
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
        await syncEngine.mutations.updateReadingItem(id, {
          url: url.trim(),
          title: title.trim(),
          description: description.trim() || null,
        });
      } else {
        await syncEngine.mutations.addReadingItem({
          url: url.trim(),
          title: title.trim(),
          description: description.trim() || null,
        });
      }
      navigate("/reading");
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
      await syncEngine.mutations.deleteReadingItem(id);
      navigate("/reading");
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <div className="pb-40">
      <PageHeader back="/reading" title={editing ? "Edit" : "Save to read"} />

      <div className="space-y-5 px-4 pt-2">
        <Field label="URL" error={show(errors.url)}>
          <Input
            type="url"
            inputMode="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://…"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </Field>

        <Field
          label="Title"
          error={show(errors.title)}
          hint={
            fetchingTitle ? (
              <span className="flex items-center gap-1">
                <Loader2 className="h-3 w-3 animate-spin" /> Fetching the page title…
              </span>
            ) : null
          }
        >
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What is it?"
          />
        </Field>

        <Field label="Description">
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Why you saved it, what to look for…"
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
          <Button variant="secondary" size="lg" className="text-warn" onClick={remove} disabled={saving} aria-label="Delete item">
            <Trash2 className="h-5 w-5" />
          </Button>
        )}
        <Button onClick={save} size="lg" className="flex-1" disabled={saving}>
          {saving ? (
            "Saving…"
          ) : (
            <>
              <Check className="mr-2 h-5 w-5" /> {editing ? "Save changes" : "Save"}
            </>
          )}
        </Button>
      </StickyActions>
    </div>
  );
}

