import { Link } from "react-router-dom";
import { LayoutGrid, LogOut, Plus } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useAuth } from "@/lib/auth";
import { useOnline } from "@/lib/online";
import { cn } from "@/lib/utils";
import { MODULE_GROUPS, MODULES, type ModuleKey } from "@/lib/modules";

interface SidebarProps {
  active: ModuleKey | null;
  onLog: () => void;
  workstreams: { active: number; waiting: number };
}

// Desktop navigation: every module grouped down the left, so nothing hides
// behind More when there's room to show it all.
export function Sidebar({ active, onLog, workstreams }: SidebarProps) {
  const { signOut, offline } = useAuth();
  const online = useOnline();
  const connected = online && !offline;
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-bg pt-[max(1rem,env(safe-area-inset-top))] lg:flex">
      <div className="px-4 pb-2">
        <button
          type="button"
          onClick={onLog}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent text-[15px] font-semibold text-bg transition hover:bg-accent/90 active:scale-[0.98]"
        >
          <Plus className="h-5 w-5" aria-hidden />
          Log something
        </button>
      </div>
      <nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto pb-2">
        {MODULE_GROUPS.map((g) => (
          <div key={g}>
            <h2 className="px-5 pb-1 pt-2.5 text-xs font-semibold uppercase tracking-wider text-muted">{g}</h2>
            {MODULES.filter((m) => m.group === g).map((m) => {
              const Icon = m.icon;
              const on = active === m.key;
              return (
                <Link
                  key={m.key}
                  to={m.to}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "mx-2 flex h-9 items-center gap-2.5 rounded-[10px] px-3 text-sm",
                    on ? "bg-accent/10 font-semibold text-accent" : "font-medium text-text hover:bg-surface2",
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" aria-hidden />
                  {m.label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="flex flex-col gap-2 border-t border-line px-4 py-3">
        <Link
          to="/workstreams"
          className="flex h-10 items-center gap-2 rounded-[10px] border border-line px-3 text-sm font-medium hover:bg-surface2"
        >
          <LayoutGrid className="h-[18px] w-[18px] text-accent" aria-hidden />
          Command Center
          {workstreams.active > 0 && (
            <span
              className={cn(
                "ml-auto min-w-[1.25rem] rounded-full px-1.5 py-0.5 text-center text-xs font-semibold tabular-nums",
                workstreams.waiting > 0 ? "bg-warn text-bg" : "bg-surface2 text-muted",
              )}
            >
              {workstreams.active}
            </span>
          )}
        </Link>
        <div className="flex items-center gap-1 text-xs text-muted">
          <span className={cn("h-2 w-2 rounded-full", connected ? "bg-success" : "bg-warn")} aria-hidden />
          <span className="flex-1">{connected ? "Online" : "Offline"}</span>
          <ThemeToggle />
          <button
            type="button"
            onClick={() => {
              if (window.confirm("Sign out of this device?")) void signOut();
            }}
            aria-label="Sign out"
            title="Sign out"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-surface2 hover:text-text"
          >
            <LogOut className="h-5 w-5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
