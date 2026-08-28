"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function WorkspaceNav({
  inboxCount,
  coupleLabel,
}: {
  inboxCount: number;
  coupleLabel: string;
}) {
  const pathname = usePathname();
  const onPlan = pathname === "/plan" || pathname.startsWith("/plan/");
  const onPeople = pathname === "/guests" || pathname.startsWith("/guests/");
  const onImport = pathname === "/import";

  const items = [
    { href: "/plan", label: "Plan", current: onPlan },
    {
      href: "/guests",
      label: "People",
      current: onPeople,
      count: inboxCount,
    },
    { href: "/import", label: "Import", current: onImport },
  ];

  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-[220px] shrink-0 flex-col border-e border-rule bg-canvas px-4 py-6 md:flex">
        <p className="text-[15px] font-medium tracking-tight">Vows</p>
        <p className="mt-1 text-sm text-ink-muted">{coupleLabel}</p>
        <nav className="mt-8 flex flex-col gap-1" aria-label="Workspace">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={item.current ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center justify-between rounded-md px-3 text-sm transition-colors",
                item.current
                  ? "bg-secondary text-ink"
                  : "text-ink-muted hover:bg-secondary/70 hover:text-ink",
              )}
            >
              <span>{item.label}</span>
              {item.count != null && item.count > 0 ? (
                <span className="tabular-nums text-oxide">{item.count}</span>
              ) : null}
            </Link>
          ))}
        </nav>
      </aside>
      <header className="sticky top-0 z-20 border-b border-rule bg-canvas/95 pt-[env(safe-area-inset-top)] backdrop-blur-sm md:hidden">
        <div className="flex h-14 items-center justify-between gap-3 px-4">
          <p className="text-[15px] font-medium tracking-tight">Vows</p>
          <p className="min-w-0 truncate text-sm text-ink-muted">{coupleLabel}</p>
        </div>
      </header>
      <nav
        className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-canvas/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm md:hidden"
        aria-label="Workspace"
      >
        <div className="flex h-14 items-stretch">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={item.current ? "page" : undefined}
              className={cn(
                "flex min-h-11 flex-1 items-center justify-center gap-1.5 text-sm transition-colors",
                item.current ? "text-ink" : "text-ink-muted hover:text-ink",
              )}
            >
              {item.label}
              {item.count != null && item.count > 0 ? (
                <span className="tabular-nums text-oxide">{item.count}</span>
              ) : null}
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
