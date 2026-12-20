import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PageHeader } from "@/components/ui/PageHeader";
import { StickyActions } from "@/components/ui/StickyActions";
import { Field } from "@/components/ui/Field";
import { DateChips } from "@/components/ui/DayNav";
import { Chip, ChipRow } from "@/components/ui/Chip";
import { syncEngine } from "@/lib/sync";
import { todayIsoDate } from "@/lib/utils";
import type { TradeCurrency } from "../types";
import { CURRENCIES, formatMoney } from "../types";

// Record a position you already hold (bought before you started logging, or
// transferred in). It's a buy under the hood — so it rolls into the position
// math — but flagged `is_opening` so it stays out of the trade log and carries
// no forward-looking target/thesis.
export default function AddHolding() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [ticker, setTicker] = useState((params.get("ticker") ?? "").toUpperCase());
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState("");
  const [currency, setCurrency] = useState<TradeCurrency>("USD");
  const [acquiredAt, setAcquiredAt] = useState(todayIsoDate());
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const qtyNum = Number(quantity);
  const priceNum = Number(price);

  const errors = {
    ticker: ticker.trim() ? null : "Enter the ticker, e.g. AAPL.",
    quantity: Number.isFinite(qtyNum) && qtyNum > 0 ? null : "How many shares do you hold? Must be more than 0.",
    price: price.trim() !== "" && Number.isFinite(priceNum) && priceNum >= 0 ? null : "Enter your average cost per share.",
  };
  const valid = Object.values(errors).every((e) => e === null);
  const [attempted, setAttempted] = useState(false);
  const show = (e: string | null) => (attempted ? e : null);

  const total = useMemo(
    () => (Number.isFinite(qtyNum) && Number.isFinite(priceNum) ? qtyNum * priceNum : 0),
    [qtyNum, priceNum],
  );

  async function save() {
    if (saving) return;
    if (!valid) {
      setAttempted(true);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await syncEngine.mutations.addShareTrade({
        ticker,
        side: "buy",
        quantity: qtyNum,
        price: priceNum,
        currency,
        traded_at: acquiredAt,
        notes: notes.trim() === "" ? null : notes.trim(),
        is_opening: true,
      });
      navigate("/shares");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="pb-44">
      <PageHeader back="/shares" title="Add a holding" />

      <div className="space-y-5 px-4 pt-2">
        <p className="rounded-xl border border-line bg-surface2 px-4 py-3 text-sm text-muted">
          Record shares you already own at your average cost. It won't appear in the
          trade log — log a buy instead if this is a new decision.
        </p>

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
          <Field label="Shares held" error={show(errors.quantity)}>
            <Input
              type="number"
              inputMode="decimal"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="0"
            />
          </Field>
          <Field label="Avg cost / share" error={show(errors.price)}>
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

        <Field label="Acquired" as="div">
          <DateChips value={acquiredAt} onChange={setAcquiredAt} max={todayIsoDate()} label="Acquired" />
        </Field>


        <Field label="Notes — optional">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Where it's held, why you own it…"
            rows={3}
            className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-base text-text placeholder:text-muted outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
        </Field>

        {error && (
          <div className="rounded-xl border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn">
            {error}
          </div>
        )}
      </div>

      <StickyActions
        summary={
          <>
            <span>Cost basis</span>
            <span className="font-semibold tabular-nums text-text">{formatMoney(total, currency)}</span>
          </>
        }
      >
        <Button onClick={save} size="lg" className="w-full" disabled={saving}>
          {saving ? (
            "Saving…"
          ) : (
            <>
              <Check className="mr-2 h-5 w-5" /> Add holding
            </>
          )}
        </Button>
      </StickyActions>
    </div>
  );
}
