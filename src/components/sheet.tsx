"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Sheet({
  labelledBy,
  onClose,
  children,
}: {
  labelledBy: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement;
    const close = panelRef.current?.querySelector<HTMLElement>(
      "[data-sheet-close]",
    );
    close?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) {
        return;
      }
      const focusable = [
        ...panelRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ].filter((el) => !el.hasAttribute("disabled"));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        return;
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (previous instanceof HTMLElement) {
        previous.focus();
      }
    };
  }, [labelledBy, onClose]);

  return (
    <div className="fixed inset-0 z-40 flex justify-end max-md:items-end">
      <button
        type="button"
        className="absolute inset-0 bg-ink/25"
        aria-label="Close details"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className={cn(
          "relative z-10 flex w-full flex-col overflow-y-auto bg-surface overscroll-contain",
          "max-h-[90dvh] rounded-t-lg border-t border-rule px-6 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]",
          "md:h-full md:max-h-none md:max-w-[420px] md:rounded-none md:border-s md:border-t-0 md:py-6 md:pb-6",
        )}
      >
        {children}
      </div>
    </div>
  );
}
