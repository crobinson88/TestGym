import { Link, useNavigate, useSearchParams } from "react-router-dom";
import type { LocalShareTrade } from "@/lib/db";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { StickyActions } from "@/components/ui/StickyActions";
import { SharesTabs, type SharesTab } from "../components/SharesTabs";
import {
  ArrowDownRight,
  ArrowUpRight,
  PiggyBank,
  Plus,
  TrendingUp,
} from "lucide-react";
import { cn, relativeDay } from "@/lib/utils";
import { useMarketNotes, usePositions, useShareTrades, useTips } from "../hooks";
import { formatCagr, formatMoney, formatQty, impliedCagr } from "../types";

export default function SharesView() {
  const [params] = useSearchParams();
  const view: SharesTab = params.get("view") === "trades" ? "trades" : "portfolio";
  const trades = useShareTrades();
  const positions = usePositions();
  const tips = useTips();
  const marketNotes = useMarketNotes();
  const navigate = useNavigate();

  if (
    trades === undefined ||
    positions === undefined ||
    tips === undefined ||
    marketNotes === undefined
  ) {
    return <div className="p-6 text-center text-muted">Loading…</div>;
  }


  const openPositions = positions.filter((p) => Math.abs(p.netShares) > 1e-9);
  // Opening holdings roll into positions but aren't trade decisions, so keep
  // them out of the log.
  const tradeLog = trades.filter((t) => !t.is_opening);

  // The latest buy carrying a target sets each holding's pill.
  const targetByTicker = new Map<string, (typeof trades)[number]>();
  for (const t of trades) {
    if (t.side !== "buy" || t.target_price == null || !t.target_date) continue;
    const cur = targetByTicker.get(t.ticker);
    if (!cur || t.traded_at > cur.traded_at) targetByTicker.set(t.ticker, t);
  }

  return (
    <div className="pb-44">
      <PageHeader title="Shares" />
      <div className="space-y-6 px-4">
      <SharesTabs value={view} />

      {trades.length === 0 && (
        <div className="rounded-2xl border border-dashed border-line bg-surface p-8 text-center text-muted">
          <TrendingUp className="mx-auto mb-3 h-8 w-8 text-accent" />
          Nothing here yet. Log a buy or sell, or add a holding you already own.
        </div>
      )}

      {view === "portfolio" && openPositions.length === 0 && trades.length > 0 && (
        <div className="rounded-2xl border border-dashed border-line bg-surface p-6 text-center text-muted">
          No open holdings.
        </div>
      )}

      {view === "portfolio" && openPositions.length > 0 && (
        <section>
          <h2 className="mb-2 px-1 text-xs uppercase tracking-wider text-muted">Holdings</h2>
          <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
            {openPositions.map((p) => (
              <li key={p.ticker} className="border-b border-line/50 last:border-b-0">
                <Link
                  to={`/shares/stock/${p.ticker}`}
                  className="flex items-center justify-between px-4 py-3 active:bg-surface2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-base font-semibold">{p.ticker}</span>
                      <TargetPill trade={targetByTicker.get(p.ticker)} />
                    </div>
                    <div className="text-sm text-muted">
                      {formatQty(p.netShares)} sh · avg {formatMoney(p.avgBuyPrice, p.currency)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div
                      className={cn(
                        "text-sm font-semibold tabular-nums",
                        p.netCash >= 0 ? "text-success" : "text-text",
                      )}
                    >
                      {p.netCash >= 0 ? "+" : ""}
                      {formatMoney(p.netCash, p.currency)}
                    </div>
                    <div className="text-sm text-muted">net cash</div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {view === "trades" && tradeLog.length === 0 && (
        <div className="rounded-2xl border border-dashed border-line bg-surface p-6 text-center text-muted">
          No trades logged yet.
        </div>
      )}

      {view === "trades" && tradeLog.length > 0 && (
        <section>
          <h2 className="mb-2 px-1 text-xs uppercase tracking-wider text-muted">Trade log</h2>
          <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
            {tradeLog.map((t) => (
              <li key={t.id} className="border-b border-line/50 last:border-b-0">
                <Link
                  to={`/shares/${t.id}`}
                  className="flex items-center justify-between px-4 py-3 active:bg-surface2"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        "flex h-9 w-9 items-center justify-center rounded-full",
                        t.side === "buy"
                          ? "bg-success/15 text-success"
                          : "bg-warn/15 text-warn",
                      )}
                    >
                      {t.side === "buy" ? (
                        <ArrowDownRight className="h-5 w-5" />
                      ) : (
                        <ArrowUpRight className="h-5 w-5" />
                      )}
                    </span>
                    <div>
                      <div className="text-base font-semibold">{t.ticker}</div>
                      <div className="text-sm text-muted">
                        {formatQty(t.quantity)} @ {formatMoney(t.price, t.currency)} ·{" "}
                        {relativeDay(t.traded_at)}
                      </div>
                    </div>
                  </div>
                  <div className="text-right text-sm font-semibold tabular-nums">
                    {formatMoney(t.quantity * t.price, t.currency)}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      </div>

      <StickyActions className="bottom-[calc(4.5rem+env(safe-area-inset-bottom))] pb-3 lg:bottom-0 lg:pb-4">
        <Button variant="secondary" size="lg" className="flex-1" onClick={() => navigate("/shares/add-holding")}>
          <PiggyBank className="mr-2 h-5 w-5 text-accent" /> Add holding
        </Button>
        <Button size="lg" className="flex-1" onClick={() => navigate("/shares/add")}>
          <Plus className="mr-2 h-5 w-5" /> Log trade
        </Button>
      </StickyActions>
    </div>
  );
}

function TargetPill({ trade }: { trade: LocalShareTrade | undefined }) {
  if (!trade || trade.target_price == null || !trade.target_date) return null;
  const cagr = impliedCagr(Number(trade.price), Number(trade.target_price), trade.traded_at, trade.target_date);
  return (
    <span
      className="rounded-full bg-accent/10 px-2 py-0.5 text-xs font-medium tabular-nums text-accent"
      title={`Target ${formatMoney(Number(trade.target_price), trade.currency)} by ${trade.target_date}`}
    >
      → {formatMoney(Number(trade.target_price), trade.currency)}
      {cagr != null && ` · ${formatCagr(cagr)}/yr`}
    </span>
  );
}
