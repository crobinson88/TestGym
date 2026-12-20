import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { LayoutGrid, LogOut, Pin } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useAuth } from "@/lib/auth";
import { useOnline } from "@/lib/online";
import { cn } from "@/lib/utils";
import { MODULES, moduleByKey, PINNED_COUNT, type ModuleKey } from "@/lib/modules";
import { useModuleSummaries } from "./useModuleSummaries";

interface MoreSheetProps {
  open: boolean;
  onClose: () => void;
  pinned: readonly ModuleKey[];
  onPin: (key: ModuleKey, slot: number) => void;
}

const SIGN_OUT_ARM_MS = 4000;

export default function MoreSheet({ open, onClose, pinned, onPin }: MoreSheetProps) {
  const summaries = useModuleSummaries();
  const { signOut, offline } = useAuth();
  const online = useOnline();
  // Choosing a tab: tap a slot, then the module to put in it.
  const [editSlot, setEditSlot] = useState<number | null>(null);
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!open) {
      setEditSlot(null);
      setArmed(false);
    }
  }, [open]);

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), SIGN_OUT_ARM_MS);
    return () => clearTimeout(t);
  }, [armed]);

  const tiles = editSlot === null ? MODULES.filter((m) => !pinned.includes(m.key)) : MODULES;
  const connected = online && !offline;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Everything else"
      subtitle={editSlot === null ? "Live counts on every tile" : `Tap a module for tab ${editSlot + 1}`}
    >
      <div className="grid grid-cols-3 gap-2 px-4">
        {tiles.map((m) => {
          const Icon = m.icon;
          const isPinned = pinned.includes(m.key);
          const body = (
            <>
              <Icon className="h-[22px] w-[22px] text-accent" aria-hidden />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="truncate text-sm font-semibold">{m.label}</span>
                <span className="line-clamp-2 text-xs text-muted">{summaries[m.key] ?? " "}</span>
              </span>
            </>
          );
          const cls = cn(
            "flex h-[104px] flex-col items-start justify-between rounded-2xl border bg-bg p-3 text-left transition active:scale-[0.98]",
            editSlot !== null && isPinned ? "border-accent" : "border-line hover:bg-surface2",
          );
          if (editSlot !== null)
            return (
              <button
                key={m.key}
                type="button"
                className={cls}
                onClick={() => {
                  onPin(m.key, editSlot);
                  setEditSlot(null);
                }}
              >
                {body}
              </button>
            );
          return (
            <Link key={m.key} to={m.to} onClick={onClose} className={cls}>
              {body}
            </Link>
          );
        })}
      </div>

      <div className="flex flex-col gap-2 px-4 pt-5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Your tabs</h3>
        <div className="flex flex-wrap items-center gap-2">
          {Array.from({ length: PINNED_COUNT }, (_, i) => {
            const m = moduleByKey(pinned[i]);
            const on = editSlot === i;
            return (
              <button
                key={i}
                type="button"
                aria-pressed={on}
                aria-label={`Tab ${i + 1}: ${m.label}. Change`}
                onClick={() => setEditSlot(on ? null : i)}
                className={cn(
                  "inline-flex h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-medium",
                  on ? "border-accent bg-accent/10 text-accent" : "border-line text-text hover:bg-surface2",
                )}
              >
                <Pin className="h-4 w-4" aria-hidden />
                {m.label}
              </button>
            );
          })}
          <span className="text-xs text-muted">{editSlot === null ? "Tap a tab to swap it" : "Pick its replacement above"}</span>
        </div>
      </div>

      <div className="mt-5 flex items-center gap-2 border-t border-line px-4 pt-3">
        <span className={cn("h-2 w-2 shrink-0 rounded-full", connected ? "bg-success" : "bg-warn")} aria-hidden />
        <span className="min-w-0 flex-1 truncate text-sm text-muted">
          {connected ? "Online · syncing" : "Offline · changes sync later"}
        </span>
        <ThemeToggle />
        <Link
          to="/workstreams"
          onClick={onClose}
          aria-label="Command Center"
          title="Command Center"
          className="hidden h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-surface2 hover:text-text sm:flex"
        >
          <LayoutGrid className="h-5 w-5" />
        </Link>
        <button
          type="button"
          onClick={() => (armed ? void signOut() : setArmed(true))}
          className={cn(
            "inline-flex h-11 items-center gap-1.5 rounded-xl border px-3 text-sm font-medium",
            armed ? "border-danger text-danger" : "border-line text-muted hover:text-text",
          )}
        >
          <LogOut className="h-[18px] w-[18px]" aria-hidden />
          {armed ? "Tap again to sign out" : "Sign out"}
        </button>
      </div>
    </Sheet>
  );
}
