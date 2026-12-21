"use client";

import { Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cx } from "./ui";

const ITEMS = [
  { href: "/generate", label: "Generate" },
  { href: "/research", label: "Research" },
  { href: "/possible", label: "Possible list" },
];

export function Nav() {
  const path = usePathname();
  const [count, setCount] = useState<number | null>(null);

  const hidden = path === "/login";

  useEffect(() => {
    if (hidden) return;
    const load = () =>
      fetch("/api/possible")
        .then((r) => r.json())
        .then((d) => setCount(d.items?.length ?? 0))
        .catch(() => {});
    load();
    window.addEventListener("namelab:possible", load);
    return () => window.removeEventListener("namelab:possible", load);
  }, [path, hidden]);

  if (hidden) return null;

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
      <nav aria-label="Main" className="mx-auto flex max-w-[960px] items-center gap-2 px-4 sm:gap-4">
        <Link href="/generate" className="mr-2 flex min-h-11 items-center gap-2 text-name sm:mr-6">
          <span aria-hidden className="grid size-8 place-items-center rounded-xl bg-accent text-detail font-bold text-white">N</span>
          <span className="hidden sm:inline">Name Lab</span>
        </Link>
        <ul className="flex flex-1 items-center gap-1 overflow-x-auto">
          {ITEMS.map((i) => {
            const active = path.startsWith(i.href);
            return (
              <li key={i.href}>
                <Link
                  href={i.href}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "relative flex min-h-14 items-center gap-2 px-2 text-detail font-semibold whitespace-nowrap sm:px-4",
                    active ? "text-accent-strong" : "text-muted hover:text-ink",
                  )}
                >
                  {i.label}
                  {i.href === "/possible" && count !== null && count > 0 && (
                    <span className="rounded-full bg-accent-strong px-2 text-caption font-semibold text-white" aria-label={`${count} saved`}>
                      {count}
                    </span>
                  )}
                  {active && <span aria-hidden className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-accent" />}
                </Link>
              </li>
            );
          })}
        </ul>
        <Link
          href="/settings"
          aria-label="Settings"
          aria-current={path.startsWith("/settings") ? "page" : undefined}
          className={cx(
            "grid min-h-11 min-w-11 place-items-center rounded-xl",
            path.startsWith("/settings") ? "text-accent-strong" : "text-muted hover:bg-surface hover:text-ink",
          )}
        >
          <Settings aria-hidden className="size-5" />
        </Link>
      </nav>
    </header>
  );
}
