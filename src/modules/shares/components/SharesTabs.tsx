import { useNavigate } from "react-router-dom";
import { Segmented } from "@/components/ui/Segmented";
import { useMarketNotes, useTips } from "../hooks";

export type SharesTab = "portfolio" | "trades" | "tips" | "markets";

const PATHS: Record<SharesTab, string> = {
  portfolio: "/shares",
  trades: "/shares?view=trades",
  tips: "/shares/tips",
  markets: "/shares/markets",
};

// The four Shares lists as one control, so the tip list and market notes are a
// tap away rather than rows on the portfolio screen.
export function SharesTabs({ value }: { value: SharesTab }) {
  const navigate = useNavigate();
  const tips = useTips();
  const notes = useMarketNotes();
  const watching = tips?.filter((t) => t.status === "watching").length ?? 0;
  const badge = (n: number) => (n > 0 ? <span className="ml-1 text-xs tabular-nums text-accent">{n}</span> : null);
  return (
    <Segmented<SharesTab>
      label="Shares section"
      value={value}
      onChange={(next) => navigate(PATHS[next], { replace: true })}
      options={[
        { value: "portfolio", label: "Portfolio" },
        { value: "trades", label: "Trades" },
        { value: "tips", label: <>Tips{badge(watching)}</> },
        { value: "markets", label: <>Markets{badge(notes?.length ?? 0)}</> },
      ]}
    />
  );
}
