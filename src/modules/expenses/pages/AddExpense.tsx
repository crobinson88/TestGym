import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  Camera,
  Check,
  FileText,
  ImageIcon,
  Loader2,
  Paperclip,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PageHeader } from "@/components/ui/PageHeader";
import { StickyActions } from "@/components/ui/StickyActions";
import { Field } from "@/components/ui/Field";
import { DateChips } from "@/components/ui/DayNav";
import { Chip, ChipRow } from "@/components/ui/Chip";
import { useAuth } from "@/lib/auth";
import { useOnline } from "@/lib/online";
import { syncEngine } from "@/lib/sync";
import { cn, todayIsoDate } from "@/lib/utils";
import type { ExpenseStatus, TradeCurrency } from "@/lib/database.types";
import { scanReceipt } from "@/modules/venmo/receipt";
import { useExpense, useExpenses } from "../hooks";
import {
  CURRENCIES,
  EXPENSE_CATEGORIES,
  EXPENSE_STATUSES,
  STATUS_LABEL,
  formatMoney,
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
  const errors = {
    amount: parsedAmount !== null ? null : "Enter the amount, e.g. 42.50.",
    merchant: merchant.trim() ? null : "Who did you pay?",
    via: via.trim() ? null : "Who pays you back? Pick one below or type a new one.",
  };
  const valid = !errors.amount && !errors.merchant && !errors.via && !!date;
  const [attempted, setAttempted] = useState(false);
  const show = (e: string | null) => (attempted ? e : null);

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
    if (saving) return;
    if (!valid || parsedAmount === null) {
      setAttempted(true);
      return;
    }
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
    <div className="pb-44">
      <PageHeader onBack={back} title={editing ? "Edit expense" : "Add expense"} />

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile(true)} />
      <input ref={libraryRef} type="file" accept="image/*" className="hidden" onChange={onFile(true)} />
      <input ref={attachRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={onFile(false)} />

      <div className="space-y-5 px-4 pt-2">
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
          <Field label="Amount" error={show(errors.amount)}>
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

        <Field label="Merchant" error={show(errors.merchant)}>
          <Input value={merchant} onChange={(e) => setMerchant(e.target.value)} placeholder="Who you paid" />
        </Field>

        <Field label="Reimburse via" error={show(errors.via)}>
          <Input
            value={via}
            onChange={(e) => setVia(e.target.value)}
            placeholder="Who pays you back — TGM, a client, Venmo…"
          />
        </Field>
        {tags.length > 0 && (
          <ChipRow label="Recent reimbursers" className="-mt-3">
            {tags.map((t) => (
              <Chip key={t} active={tagKey(t) === tagKey(via)} onClick={() => setVia(t)}>
                {t}
              </Chip>
            ))}
          </ChipRow>
        )}

        <Field label="Date" as="div">
          <DateChips value={date} onChange={setDate} max={today} />
        </Field>

        <Field label="Category" as="div" hint="Optional — tap again to clear.">
          <div className="flex flex-wrap gap-2">
            {EXPENSE_CATEGORIES.map((c) => (
              <Chip key={c} active={category === c} onClick={() => setCategory((cur) => (cur === c ? null : c))}>
                {c}
              </Chip>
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
          <span className="flex items-center justify-between text-sm font-medium">
            Receipts
            {uploading && (
              <span className="flex items-center gap-1 font-normal text-muted">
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
                  className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-bg/80 text-text"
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

        <Field label="Status" as="div">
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
      </div>

      <StickyActions
        summary={
          parsedAmount !== null || via.trim() ? (
            <>
              <span className="truncate">{via.trim() ? `Reimbursed by ${via.trim()}` : "Who pays you back?"}</span>
              {parsedAmount !== null && (
                <span className="shrink-0 font-semibold tabular-nums text-text">{formatMoney(parsedAmount, currency)}</span>
              )}
            </>
          ) : undefined
        }
      >
        {editing && (
          <Button variant="secondary" size="lg" className="text-warn" onClick={remove} disabled={saving} aria-label="Delete expense">
            <Trash2 className="h-5 w-5" />
          </Button>
        )}
        <Button onClick={save} size="lg" className="flex-1" disabled={saving || uploading}>
          {saving ? (
            "Saving…"
          ) : uploading ? (
            "Uploading receipt…"
          ) : (
            <>
              <Check className="mr-2 h-5 w-5" /> {editing ? "Save changes" : "Save expense"}
            </>
          )}
        </Button>
      </StickyActions>
    </div>
  );
}

