"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { getInboxCount } from "@/app/(workspace)/inbox-count";
import { BrandLockup, BrandMark, PRODUCT_NAME } from "@/components/brand-mark";
import { CoupleLine } from "@/components/page-header";
import { cn } from "@/lib/utils";

export function WorkspaceNav({
  inboxCount,
  coupleLabel,
}: {
  inboxCount: number;
  coupleLabel: string;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [count, setCount] = useState(inboxCount);

  useEffect(() => {
    setCount(inboxCount);
  }, [inboxCount]);

  useEffect(() => {
    let cancelled = false;

    function refresh() {
      void getInboxCount().then((next) => {
        if (!cancelled) {
          setCount(next);
        }
      });
    }

    refresh();
    function onVisible() {
      if (document.visibilityState === "visible") {
        refresh();
      }
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pathname, searchParams]);

  const onPlan = pathname === "/plan" || pathname.startsWith("/plan/");
  const onPeople = pathname === "/guests" || pathname.startsWith("/guests/");
  const onImport = pathname === "/import";

  const items = [
    { href: "/plan", label: "Plan", current: onPlan },
    {
      href: "/guests",
      label: "People",
      current: onPeople,
      count,
    },
    { href: "/import", label: "Import", current: onImport },
  ];

  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-[220px] shrink-0 flex-col border-e border-rule bg-canvas px-4 py-6 md:flex">
        <BrandLockup />
        <CoupleLine className="mt-3" label={coupleLabel} />
        <nav className="mt-8 flex flex-col gap-1" aria-label="Workspace">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={item.current ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center justify-between rounded-md px-3 text-sm transition-colors",
                item.current
                  ? "border-s-2 border-oxide bg-secondary text-ink"
                  : "border-s-2 border-transparent text-ink-muted hover:bg-secondary/70 hover:text-ink",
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
        <div className="flex h-20 items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center" aria-label={PRODUCT_NAME}>
            <BrandMark size={64} />
            <span className="sr-only">{PRODUCT_NAME}</span>
          </div>
          <CoupleLine className="min-w-0 truncate text-end" label={coupleLabel} />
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
                "relative flex min-h-11 flex-1 items-center justify-center gap-1.5 text-sm transition-colors",
                item.current ? "text-ink" : "text-ink-muted hover:text-ink",
              )}
            >
              {item.current ? (
                <span
                  aria-hidden
                  className="absolute inset-x-0 top-0 h-0.5 bg-oxide"
                />
              ) : null}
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
