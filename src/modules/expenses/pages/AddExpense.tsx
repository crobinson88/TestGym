import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  Camera,
  Check,
  ChevronLeft,
  FileText,
  ImageIcon,
  Loader2,
  Paperclip,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/lib/auth";
import { useOnline } from "@/lib/online";
import { syncEngine } from "@/lib/sync";
import { addDays, cn, todayIsoDate } from "@/lib/utils";
import type { ExpenseStatus, TradeCurrency } from "@/lib/database.types";
import { scanReceipt } from "@/modules/venmo/receipt";
import { useExpense, useExpenses } from "../hooks";
import {
  CURRENCIES,
  EXPENSE_CATEGORIES,
  EXPENSE_STATUSES,
  STATUS_LABEL,
  parseAmount,
  reimburseTags,
  tagKey,
} from "../compute";
import { STATUS_STYLE } from "../statusStyle";
import { isPdf, receiptUrlMap, removeReceipts, uploadReceipt } from "../storage";

export default function AddExpense() {
  const navigate = useNavigate();
  const location = useLocation();
  // Back to wherever we came from (keeps the list's filters); a deep link has
  // no in-app history, so it falls back to the list.
  const back = () => (location.key === "default" ? navigate("/expenses") : navigate(-1));
  const { id } = useParams<{ id: string }>();
  const [params] = useSearchParams();
  const editing = !!id;
  const existing = useExpense(id);
  const all = useExpenses();
  const { session } = useAuth();
  const online = useOnline();
  const today = todayIsoDate();

  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<TradeCurrency>("USD");
  const [merchant, setMerchant] = useState("");
  const [via, setVia] = useState(params.get("via") ?? "");
  const [category, setCategory] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<ExpenseStatus>("pending");
  const [receipts, setReceipts] = useState<string[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [hydrated, setHydrated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [scanNote, setScanNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Receipts uploaded on this screen; dropping one before saving deletes it
  // straight away, while a saved receipt is only deleted once the save lands.
  const fresh = useRef(new Set<string>());

  // The scan resolves after a wait; read the fields as they are then, so it
  // never overwrites what was typed meanwhile.
  const merchantRef = useRef(merchant);
  const amountRef = useRef(amount);
  merchantRef.current = merchant;
  amountRef.current = amount;

  const cameraRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);
  const attachRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing && existing && !hydrated) {
      setDate(existing.spent_on);
      setAmount(Number(existing.amount).toFixed(2));
      setCurrency(existing.currency);
      setMerchant(existing.merchant);
      setVia(existing.reimburse_via);
      setCategory(existing.category);
      setNotes(existing.notes ?? "");
      setStatus(existing.status);
      setReceipts(existing.receipts ?? []);
      setHydrated(true);
    }
  }, [editing, existing, hydrated]);

  useEffect(() => {
    const missing = receipts.filter((p) => !urls[p]);
    if (missing.length === 0 || !online) return;
    let cancelled = false;
    receiptUrlMap(missing).then((map) => {
      if (!cancelled) setUrls((cur) => ({ ...cur, ...map }));
    });
    return () => {
      cancelled = true;
    };
  }, [receipts, urls, online]);

  const tags = useMemo(() => reimburseTags(all ?? []), [all]);
  const parsedAmount = parseAmount(amount);
  const valid = parsedAmount !== null && merchant.trim() !== "" && via.trim() !== "" && !!date;

  async function attach(file: File, scan: boolean) {
    if (!online) {
      setError("Receipts need a connection — save the expense now and add the photo later.");
      return;
    }
    setError(null);
    setScanNote(null);
    setUploading(true);
    if (scan) setScanning(true);

    const upload = uploadReceipt(file)
      .then((path) => {
        fresh.current.add(path);
        setReceipts((cur) => [...cur, path]);
      })
      .catch((err: Error) => setError(`Couldn't upload the receipt: ${err.message}`))
      .finally(() => setUploading(false));

    const read =
      scan && session
        ? scanReceipt(file, session.access_token)
            .then((r) => {
              const filled: string[] = [];
              if (r.merchant && !merchantRef.current.trim()) {
                setMerchant(r.merchant);
                filled.push("merchant");
              }
              if (r.total != null && r.total > 0 && !amountRef.current.trim()) {
                setAmount(r.total.toFixed(2));
                filled.push("amount");
              }
              setScanNote(
                filled.length > 0
                  ? `Read the ${filled.join(" and ")} from the receipt — check them.`
                  : "Receipt attached. Nothing new to fill in.",
              );
            })
            .catch(() => setScanNote("Receipt attached, but it couldn't be read — type the details."))
            .finally(() => setScanning(false))
        : Promise.resolve();

    await Promise.all([upload, read]);
  }

  function onFile(scan: boolean) {
    return (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (file) void attach(file, scan && file.type.startsWith("image/"));
    };
  }

  function dropReceipt(path: string) {
    setReceipts((cur) => cur.filter((p) => p !== path));
    if (fresh.current.has(path)) {
      fresh.current.delete(path);
      void removeReceipts([path]).catch(() => undefined);
    }
  }

  async function save() {
    if (!valid || saving || parsedAmount === null) return;
    setSaving(true);
    setError(null);
    const fields = {
      spent_on: date,
      merchant,
      amount: parsedAmount,
      currency,
      category,
      reimburse_via: via,
      receipts,
      notes: notes || null,
    };
    try {
      if (editing && id && existing) {
        await syncEngine.mutations.updateExpense(id, fields);
        if (status !== existing.status) {
          await syncEngine.mutations.setExpenseStatus([id], status);
        }
        const dropped = (existing.receipts ?? []).filter((p) => !receipts.includes(p));
        void removeReceipts(dropped).catch(() => undefined);
      } else {
        const row = await syncEngine.mutations.addExpense(fields);
        if (status !== "pending") await syncEngine.mutations.setExpenseStatus([row.id], status);
      }
      fresh.current.clear();
      back();
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  async function remove() {
    if (!id || saving) return;
    setSaving(true);
    try {
      await syncEngine.mutations.deleteExpense(id);
      navigate("/expenses");
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  if (editing && existing === null) {
    return <div className="p-6 text-center text-muted">That expense no longer exists.</div>;
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line px-2 py-3">
        <button
          onClick={back}
          className="flex h-11 w-11 items-center justify-center rounded-xl text-text hover:bg-surface2"
          aria-label="Back"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
        <span className="font-medium text-text">{editing ? "Edit expense" : "Add expense"}</span>
      </div>

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile(true)} />
      <input ref={libraryRef} type="file" accept="image/*" className="hidden" onChange={onFile(true)} />
      <input ref={attachRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={onFile(false)} />

      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        {!editing && (
          <section className="space-y-3 rounded-2xl border border-line bg-surface p-4">
            <div>
              <p className="font-semibold">Scan a receipt</p>
              <p className="text-sm text-muted">
                Attaches the photo and fills in the merchant and total.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => cameraRef.current?.click()} disabled={scanning || !online}>
                <Camera className="mr-2 h-5 w-5" /> Take photo
              </Button>
              <Button variant="secondary" onClick={() => libraryRef.current?.click()} disabled={scanning || !online}>
                <ImageIcon className="mr-2 h-5 w-5" /> Choose
              </Button>
            </div>
            {!online && <p className="text-xs text-muted">Offline — scanning needs a connection.</p>}
            {scanning && (
              <p className="flex items-center gap-2 text-sm text-muted">
                <Loader2 className="h-4 w-4 animate-spin" /> Reading receipt…
              </p>
            )}
            {scanNote && !scanning && <p className="text-sm text-accent">{scanNote}</p>}
          </section>
        )}

        <div className="grid grid-cols-[1fr_auto] gap-2">
          <Field label="Amount">
            <Input
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="text-lg font-semibold tabular-nums"
            />
          </Field>
          <Field label="Currency">
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as TradeCurrency)}
              className="h-12 rounded-xl border border-line bg-surface px-3 text-base text-text outline-none focus:border-accent"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Merchant">
          <Input value={merchant} onChange={(e) => setMerchant(e.target.value)} placeholder="Who you paid" />
        </Field>

        <Field label="Reimburse via">
          <Input
            value={via}
            onChange={(e) => setVia(e.target.value)}
            placeholder="Who pays you back — TGM, a client, Venmo…"
          />
        </Field>
        {tags.length > 0 && (
          <div className="-mt-3 flex flex-wrap gap-2">
            {tags.map((t) => {
              const on = tagKey(t) === tagKey(via);
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setVia(t)}
                  aria-pressed={on}
                  className={cn(
                    "h-9 rounded-full border px-3 text-sm transition",
                    on ? "border-accent bg-accent text-bg" : "border-line text-muted hover:text-text",
                  )}
                >
                  {t}
                </button>
              );
            })}
          </div>
        )}

        <Field label="Date" group>
          <div className="flex gap-2">
            {[
              { label: "Today", value: today },
              { label: "Yesterday", value: addDays(today, -1) },
            ].map((d) => (
              <button
                key={d.label}
                type="button"
                onClick={() => setDate(d.value)}
                className={cn(
                  "h-12 shrink-0 rounded-xl border px-3 text-sm font-medium transition",
                  date === d.value ? "border-accent bg-accent text-bg" : "border-line text-muted",
                )}
              >
                {d.label}
              </button>
            ))}
            <Input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
          </div>
        </Field>

        <Field label="Category" group>
          <div className="flex flex-wrap gap-2">
            {EXPENSE_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory((cur) => (cur === c ? null : c))}
                aria-pressed={category === c}
                className={cn(
                  "h-9 rounded-full border px-3 text-sm transition",
                  category === c ? "border-accent bg-accent text-bg" : "border-line text-muted hover:text-text",
                )}
              >
                {c}
              </button>
            ))}
          </div>
        </Field>

        <Field label="Notes">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="What it was for, project, attendees…"
            rows={3}
            className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-base text-text placeholder:text-muted outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
        </Field>

        <div className="space-y-2">
          <span className="flex items-center justify-between text-xs uppercase tracking-wide text-muted">
            Receipts
            {uploading && (
              <span className="flex items-center gap-1 normal-case">
                <Loader2 className="h-3 w-3 animate-spin" /> Uploading…
              </span>
            )}
          </span>
          <div className="flex flex-wrap gap-2">
            {receipts.map((p) => (
              <div key={p} className="relative h-20 w-20 overflow-hidden rounded-xl border border-line bg-surface2">
                <a href={urls[p]} target="_blank" rel="noreferrer" className="block h-full w-full">
                  {isPdf(p) || !urls[p] ? (
                    <span className="flex h-full w-full items-center justify-center text-muted">
                      <FileText className="h-7 w-7" />
                    </span>
                  ) : (
                    <img src={urls[p]} alt="Receipt" className="h-full w-full object-cover" />
                  )}
                </a>
                <button
                  type="button"
                  onClick={() => dropReceipt(p)}
                  aria-label="Remove receipt"
                  className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-bg/80 text-text"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => attachRef.current?.click()}
              disabled={!online || uploading}
              className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line text-xs text-muted hover:text-text disabled:opacity-40"
            >
              <Paperclip className="h-5 w-5" /> Attach
            </button>
          </div>
        </div>

        <Field label="Status" group>
          <div className="grid grid-cols-3 gap-2">
            {EXPENSE_STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatus(s)}
                aria-pressed={status === s}
                className={cn(
                  "h-11 rounded-xl border text-sm font-medium transition",
                  status === s ? STATUS_STYLE[s] : "border-line text-muted",
                )}
              >
                {STATUS_LABEL[s]}
              </button>
            ))}
          </div>
        </Field>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn">
            {error}
          </div>
        )}

        <div className="space-y-3 pt-2">
          <Button onClick={save} size="lg" className="w-full" disabled={!valid || saving || uploading}>
            {saving ? (
              "Saving…"
            ) : (
              <>
                <Check className="mr-2 h-5 w-5" /> {editing ? "Save changes" : "Save expense"}
              </>
            )}
          </Button>
          {editing && (
            <Button variant="ghost" size="lg" className="w-full text-warn" onClick={remove} disabled={saving}>
              <Trash2 className="mr-2 h-5 w-5" /> Delete
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

// `group` renders a div: a <label> forwards taps on its blank space to its
// first control, which would pick the first chip of a button group.
function Field({
  label,
  group,
  children,
}: {
  label: string;
  group?: boolean;
  children: React.ReactNode;
}) {
  const body = (
    <>
      <span className="block text-xs uppercase tracking-wide text-muted">{label}</span>
      {children}
    </>
  );
  return group ? (
    <div className="space-y-2">{body}</div>
  ) : (
    <label className="block space-y-2">{body}</label>
  );
}
