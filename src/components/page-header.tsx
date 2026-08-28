import { type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function CoupleLine({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  const parts = label.split(" & ");
  if (parts.length !== 2) {
    return <p className={cn("text-sm text-ink-muted", className)}>{label}</p>;
  }
  return (
    <p className={cn("text-sm text-ink-muted", className)}>
      {parts[0]}{" "}
      <span className="font-display italic text-oxide">&</span> {parts[1]}
    </p>
  );
}

export function PageHeader({
  title,
  meta,
  className,
  children,
}: {
  title: string;
  meta?: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <header className={cn("mb-6 md:mb-8", className)}>
      <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-oxide">
        You can’t sit with us
      </p>
      <h1 className="mt-2 font-display text-[40px] italic leading-[0.95] tracking-tight md:text-[52px]">
        {title}
      </h1>
      {meta ? <CoupleLine className="mt-2" label={meta} /> : null}
      <span aria-hidden className="mt-4 block h-0.5 w-10 bg-oxide" />
      {children ? (
        <div className="mt-4 max-w-md text-[15px] leading-6 text-ink-muted">
          {children}
        </div>
      ) : null}
    </header>
  );
}
