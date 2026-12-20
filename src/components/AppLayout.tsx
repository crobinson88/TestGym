import { Suspense, lazy, useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { activeModuleKey, isFormRoute } from "@/lib/modules";
import { useIsDesktop, useWorkstreamAlert } from "@/modules/workstreams/hooks";
import { BottomNav } from "@/components/shell/BottomNav";
import { Sidebar } from "@/components/shell/Sidebar";
import { usePinned } from "@/components/shell/usePinned";
import type { LogNotice } from "@/components/shell/LogSheet";

// Lazy so the sheets (and the module data their counts read) ride in their own
// chunks rather than the shell.
const NewTaskDialog = lazy(() =>
  import("@/modules/tdl/components/NewTaskDialog").then((m) => ({ default: m.NewTaskDialog })),
);
const LogSheet = lazy(() => import("@/components/shell/LogSheet"));
const MoreSheet = lazy(() => import("@/components/shell/MoreSheet"));

// Screens that need the full desktop width (dense boards and documents).
function isWideRoute(pathname: string): boolean {
  return (
    pathname.startsWith("/tdl") ||
    pathname.startsWith("/workstreams") ||
    /^\/shares\/stock\/[^/]+\/(model|annotate)/.test(pathname)
  );
}

const NOTICE_MS = 5000;

export function AppLayout() {
  const { pathname } = useLocation();
  const [logOpen, setLogOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [notice, setNotice] = useState<LogNotice | null>(null);
  const { pinned, pin } = usePinned();
  const isDesktop = useIsDesktop();
  const workstreams = useWorkstreamAlert(isDesktop);
  const active = activeModuleKey(pathname);
  const form = isFormRoute(pathname);

  useEffect(() => {
    setLogOpen(false);
    setMoreOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(t);
  }, [notice]);

  return (
    <div className="flex min-h-full flex-col pt-[env(safe-area-inset-top)] lg:pl-60">
      <Sidebar active={active} onLog={() => setLogOpen(true)} workstreams={workstreams} />

      <main
        className={cn(
          "w-full flex-1 overflow-x-hidden",
          form ? "pb-8" : "pb-28 lg:pb-10",
          !isWideRoute(pathname) && "lg:mx-auto lg:max-w-[760px]",
        )}
      >
        <Outlet />
      </main>

      {!form && (
        <BottomNav
          pinned={pinned}
          active={active}
          moreOpen={moreOpen}
          onLog={() => setLogOpen(true)}
          onMore={() => setMoreOpen((o) => !o)}
        />
      )}

      {notice && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-28 z-50 mx-auto flex h-[52px] max-w-md items-center justify-between rounded-2xl border border-line bg-surface2 pl-4 pr-2 text-sm shadow-lg lg:bottom-6"
        >
          <span className="truncate">{notice.message}</span>
          {notice.undo && (
            <button
              type="button"
              onClick={async () => {
                const undo = notice.undo;
                setNotice(null);
                await undo?.();
              }}
              className="h-11 shrink-0 px-3 font-semibold text-accent"
            >
              Undo
            </button>
          )}
        </div>
      )}

      <Suspense fallback={null}>
        {logOpen && (
          <LogSheet open onClose={() => setLogOpen(false)} onNewTask={() => setNewTaskOpen(true)} onLogged={setNotice} />
        )}
        {moreOpen && <MoreSheet open onClose={() => setMoreOpen(false)} pinned={pinned} onPin={pin} />}
        {newTaskOpen && <NewTaskDialog onClose={() => setNewTaskOpen(false)} />}
      </Suspense>
    </div>
  );
}
