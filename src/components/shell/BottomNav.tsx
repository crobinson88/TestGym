import { Link } from "react-router-dom";
import { LayoutGrid, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { moduleByKey, type ModuleKey } from "@/lib/modules";

interface BottomNavProps {
  pinned: readonly ModuleKey[];
  active: ModuleKey | null;
  onLog: () => void;
  onMore: () => void;
  moreOpen: boolean;
}

// Three pinned tabs, the + in the middle of the bar (so it never sits over the
// page), and More for everything else.
export function BottomNav({ pinned, active, onLog, onMore, moreOpen }: BottomNavProps) {
  const [a, b, c] = pinned.map(moduleByKey);
  const tab = (m: ReturnType<typeof moduleByKey>) => {
    const Icon = m.icon;
    const on = active === m.key && !moreOpen;
    return (
      <Link
        key={m.key}
        to={m.to}
        aria-current={on ? "page" : undefined}
        className={cn(
          "flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-xs",
          on ? "font-semibold text-accent" : "font-medium text-muted",
        )}
      >
        <Icon className="h-6 w-6" aria-hidden />
        <span className="max-w-full truncate px-1">{m.label}</span>
      </Link>
    );
  };
  const pinnedKeys = new Set(pinned);
  const moreActive = moreOpen || (active !== null && !pinnedKeys.has(active));
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 px-2 pt-1.5 backdrop-blur pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden"
    >
      <div className="mx-auto flex max-w-xl items-start">
        {tab(a)}
        {tab(b)}
        <div className="flex flex-1 justify-center">
          <button
            type="button"
            onClick={onLog}
            aria-label="Log something"
            className="-mt-4 flex h-14 w-14 items-center justify-center rounded-[18px] border-4 border-bg bg-accent text-bg shadow-lg shadow-accent/20 transition active:scale-[0.96] box-content"
          >
            <Plus className="h-7 w-7" strokeWidth={2.5} />
          </button>
        </div>
        {tab(c)}
        <button
          type="button"
          onClick={onMore}
          aria-expanded={moreOpen}
          className={cn(
            "flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-xs",
            moreActive ? "font-semibold text-accent" : "font-medium text-muted",
          )}
        >
          <LayoutGrid className="h-6 w-6" aria-hidden />
          More
        </button>
      </div>
    </nav>
  );
}
