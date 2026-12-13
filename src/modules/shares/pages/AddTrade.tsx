import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Check,
  FileSpreadsheet,
  ImagePlus,
  Link2,
  Plus,
  Sheet,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PageHeader } from "@/components/ui/PageHeader";
import { StickyActions } from "@/components/ui/StickyActions";
import { DateChips } from "@/components/ui/DayNav";
import { Chip, ChipRow } from "@/components/ui/Chip";
import { Disclosure, Field } from "@/components/ui/Field";
import { syncEngine } from "@/lib/sync";
import { cn, todayIsoDate } from "@/lib/utils";
import type { TradeCurrency, TradeModel, TradeSide } from "../types";
import { CURRENCIES, formatCagr, formatMoney, impliedCagr } from "../types";
import { uploadModelFiles, uploadTradeImages } from "../storage";

export default function AddTrade() {
  const navigate = useNavigate();
  const [side, setSide] = useState<TradeSide>("buy");
  const [ticker, setTicker] = useState("");
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState("");
  const [currency, setCurrency] = useState<TradeCurrency>("USD");
  const [tradedAt, setTradedAt] = useState(todayIsoDate());
  const [targetPrice, setTargetPrice] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [notes, setNotes] = useState("");
  const [links, setLinks] = useState<string[]>([]);
  const [images, setImages] = useState<File[]>([]);
  const [modelSheets, setModelSheets] = useState<string[]>([]);
  const [newSheet, setNewSheet] = useState("");
  const [modelFiles, setModelFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const qtyNum = Number(quantity);
  const priceNum = Number(price);
  const targetNum = Number(targetPrice);
  const isBuy = side === "buy";

  // A buy is a thesis: require a target price + a future date so the implied
  // return is always captured. Sells don't carry a target.
  const targetOk =
    !isBuy || (Number.isFinite(targetNum) && targetNum > 0 && !!targetDate && targetDate > tradedAt);

  const errors = {
    ticker: ticker.trim() ? null : "Enter the ticker, e.g. AAPL.",
    quantity: Number.isFinite(qtyNum) && qtyNum > 0 ? null : "How many shares? Must be more than 0.",
    price: price.trim() !== "" && Number.isFinite(priceNum) && priceNum >= 0 ? null : "Enter the price you paid per share.",
    targetPrice: !isBuy || (Number.isFinite(targetNum) && targetNum > 0) ? null : "A buy needs a target price.",
    targetDate: !isBuy
      ? null
      : !targetDate
        ? "Pick when you expect it to get there."
        : targetDate <= tradedAt
          ? "Target date must be after the trade date."
          : null,
  };
  const valid = Object.values(errors).every((e) => e === null) && targetOk;
  const [attempted, setAttempted] = useState(false);
  const show = (e: string | null) => (attempted ? e : null);

  const total = useMemo(
    () => (Number.isFinite(qtyNum) && Number.isFinite(priceNum) ? qtyNum * priceNum : 0),
    [qtyNum, priceNum],
  );

  const cagr = useMemo(() => {
    if (!isBuy || !(priceNum > 0) || !(targetNum > 0) || !targetDate) return null;
    return impliedCagr(priceNum, targetNum, tradedAt, targetDate);
  }, [isBuy, priceNum, targetNum, targetDate, tradedAt]);

  const previews = useMemo(
    () => images.map((f) => ({ name: f.name, url: URL.createObjectURL(f) })),
    [images],
  );

  function addImages(files: FileList | null) {
    if (!files) return;
    setImages((prev) => [...prev, ...Array.from(files)]);
  }

  function addModelFiles(files: FileList | null) {
    if (!files) return;
    setModelFiles((prev) => [...prev, ...Array.from(files)]);
  }

  function addSheet() {
    const url = newSheet.trim();
    if (!url) return;
    setModelSheets((prev) => [...prev, url]);
    setNewSheet("");
  }

  async function save() {
    if (saving) return;
    if (!valid) {
      setAttempted(true);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      // Images + model files upload to Storage at save time; text syncs offline
      // but uploads need a connection. Upload first so a failure aborts before
      // we persist.
      const imagePaths = images.length > 0 ? await uploadTradeImages(images) : [];
      const fileModels = modelFiles.length > 0 ? await uploadModelFiles(modelFiles) : [];
      const sheetModels: TradeModel[] = modelSheets.map((url) => ({
        kind: "sheet",
        name: url,
        url,
        path: null,
      }));
      await syncEngine.mutations.addShareTrade({
        ticker,
        side,
        quantity: qtyNum,
        price: priceNum,
        currency,
        traded_at: tradedAt,
        notes: notes.trim() === "" ? null : notes.trim(),
        target_price: isBuy && Number.isFinite(targetNum) ? targetNum : null,
        target_date: isBuy && targetDate ? targetDate : null,
        links: links.map((l) => l.trim()).filter(Boolean),
        images: imagePaths,
        models: [...sheetModels, ...fileModels],
      });
      navigate("/shares");
    } catch (err) {
      const hadUploads = images.length > 0 || modelFiles.length > 0;
      setError(
        hadUploads
          ? "Couldn't upload attachments — check your connection, or remove files to save the trade offline."
          : (err as Error).message,
      );
    } finally {
      setSaving(false);
    }
  }

  const extrasCount = (notes.trim() ? 1 : 0) + links.filter((l) => l.trim()).length + images.length + modelSheets.length + modelFiles.length;
  const extrasSummary =
    [
      notes.trim() && "Notes",
      links.length > 0 && `${links.length} link${links.length === 1 ? "" : "s"}`,
      images.length > 0 && `${images.length} image${images.length === 1 ? "" : "s"}`,
      modelSheets.length + modelFiles.length > 0 && `${modelSheets.length + modelFiles.length} model${modelSheets.length + modelFiles.length === 1 ? "" : "s"}`,
    ]
      .filter(Boolean)
      .join(" · ") || "Why this trade, plus anything to attach";

  return (
    <div className="pb-48">
      <PageHeader back="/shares" title="Log a trade" />

      <div className="space-y-5 px-4 pt-2">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Side">
          {(["buy", "sell"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={side === s}
              onClick={() => setSide(s)}
              className={cn(
                "h-12 rounded-xl border text-base font-semibold capitalize transition active:scale-[0.98]",
                side === s
                  ? s === "buy"
                    ? "border-success bg-success/15 text-success"
                    : "border-warn bg-warn/15 text-warn"
                  : "border-line bg-surface text-muted",
              )}
            >
              {s}
            </button>
          ))}
        </div>

        <Field label="Ticker" error={show(errors.ticker)}>
          <Input
            value={ticker}
            onChange={(e) => setTicker(e.target.value.toUpperCase())}
            placeholder="e.g. AAPL"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Quantity" error={show(errors.quantity)}>
            <Input
              type="number"
              inputMode="decimal"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="0"
            />
          </Field>
          <Field label="Price / share" error={show(errors.price)}>
            <Input
              type="number"
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="0.00"
            />
          </Field>
        </div>

        <Field label="Currency" as="div">
          <ChipRow>
            {CURRENCIES.map((c) => (
              <Chip key={c} active={currency === c} onClick={() => setCurrency(c)}>
                {c}
              </Chip>
            ))}
          </ChipRow>
        </Field>

        <Field label="Date" as="div">
          <DateChips value={tradedAt} onChange={setTradedAt} max={todayIsoDate()} label="Trade date" />
        </Field>

        {isBuy && (
          <div className="space-y-3 rounded-2xl border border-line bg-surface p-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Target price" error={show(errors.targetPrice)}>
                <Input
                  type="number"
                  inputMode="decimal"
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  placeholder="0.00"
                />
              </Field>
              <Field label="Target by" error={targetDate && targetDate <= tradedAt ? errors.targetDate : show(errors.targetDate)}>
                <Input
                  type="date"
                  value={targetDate}
                  min={tradedAt}
                  onChange={(e) => setTargetDate(e.target.value)}
                />
              </Field>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-surface2 px-4 py-3">
              <span className="text-sm text-muted">Implied CAGR</span>
              <span
                className={cn(
                  "text-2xl font-bold tabular-nums",
                  cagr == null ? "text-muted" : cagr >= 0 ? "text-success" : "text-warn",
                )}
              >
                {cagr == null ? "—" : formatCagr(cagr)}
              </span>
            </div>
          </div>
        )}

        <Disclosure title="Notes, links, images, model" summary={extrasSummary} defaultOpen={extrasCount > 0}>
          <Field label="Notes — why this trade?">
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Thesis, catalyst, target, risk…"
              rows={4}
              className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-base text-text placeholder:text-muted outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
            />
          </Field>

          <Field label="Links" as="div">
            <div className="space-y-2">
              {links.map((link, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Link2 className="h-4 w-4 shrink-0 text-muted" />
                  <Input
                    type="url"
                    inputMode="url"
                    aria-label={`Link ${i + 1}`}
                    value={link}
                    onChange={(e) => setLinks((prev) => prev.map((l, j) => (j === i ? e.target.value : l)))}
                    placeholder="https://…"
                  />
                  <button
                    type="button"
                    onClick={() => setLinks((prev) => prev.filter((_, j) => j !== i))}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-surface2"
                    aria-label="Remove link"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              ))}
              <Button variant="secondary" size="sm" onClick={() => setLinks((prev) => [...prev, ""])} className="w-full">
                <Plus className="mr-1 h-4 w-4" /> Add link
              </Button>
            </div>
          </Field>

          <Field label="Images" as="div">
            <div className="space-y-2">
              {previews.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {previews.map((p, i) => (
                    <div key={p.url} className="relative">
                      <img src={p.url} alt={p.name} className="h-24 w-full rounded-xl border border-line object-cover" />
                      <button
                        type="button"
                        onClick={() => setImages((prev) => prev.filter((_, j) => j !== i))}
                        className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-bg/80 text-text"
                        aria-label="Remove image"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <label className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-surface2 text-base font-medium text-text transition active:scale-[0.98]">
                <ImagePlus className="h-5 w-5 text-accent" />
                Add images
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    addImages(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          </Field>

          <Field label="Model — Excel upload or Google Sheet" as="div">
            <div className="space-y-2">
              {modelSheets.map((url, i) => (
                <div
                  key={`${url}-${i}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface2 px-3 py-2 text-sm"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Sheet className="h-4 w-4 shrink-0 text-success" />
                    <span className="truncate">{url}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setModelSheets((prev) => prev.filter((_, j) => j !== i))}
                    className="flex h-9 w-9 shrink-0 items-center justify-center text-muted hover:text-text"
                    aria-label="Remove sheet"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
              <div className="flex items-center gap-2">
                <Input
                  type="url"
                  inputMode="url"
                  aria-label="Google Sheet link"
                  value={newSheet}
                  onChange={(e) => setNewSheet(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addSheet();
                    }
                  }}
                  placeholder="Google Sheet link"
                />
                <Button size="sm" onClick={addSheet} disabled={!newSheet.trim()} aria-label="Add sheet">
                  <Plus className="h-4 w-4" />
                </Button>
              </div>

              {modelFiles.length > 0 && (
                <ul className="space-y-1">
                  {modelFiles.map((f, i) => (
                    <li
                      key={`${f.name}-${i}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface2 px-3 py-2 text-sm"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <FileSpreadsheet className="h-4 w-4 shrink-0 text-accent" />
                        <span className="truncate">{f.name}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setModelFiles((prev) => prev.filter((_, j) => j !== i))}
                        className="flex h-9 w-9 shrink-0 items-center justify-center text-muted hover:text-text"
                        aria-label="Remove file"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <label className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-surface2 text-base font-medium text-text transition active:scale-[0.98]">
                <Upload className="h-5 w-5 text-accent" />
                Upload Excel model
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    addModelFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          </Field>
        </Disclosure>

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn">
            <Trash2 className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </div>
        )}
      </div>

      <StickyActions
        summary={
          <>
            <span className="truncate">
              {qtyNum > 0 ? qtyNum : 0} {ticker.trim() || "shares"} × {formatMoney(Number.isFinite(priceNum) ? priceNum : 0, currency)}
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-text">{formatMoney(total, currency)}</span>
          </>
        }
      >
        <Button onClick={save} size="lg" className="w-full" disabled={saving}>
          {saving ? (
            "Saving…"
          ) : (
            <>
              <Check className="mr-2 h-5 w-5" /> Save {side}
            </>
          )}
        </Button>
      </StickyActions>
    </div>
  );
}
