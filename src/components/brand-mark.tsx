import Image from "next/image";
import { cn } from "@/lib/utils";

export const PRODUCT_NAME = "You can’t sit with us";

export function BrandMark({
  size = 64,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <Image
      src="/brand/mark.png"
      alt=""
      width={size}
      height={size}
      className={cn("shrink-0", className)}
      priority
    />
  );
}

export function BrandLockup({ className }: { className?: string }) {
  return (
    <div
      className={cn("flex w-[168px] flex-col gap-1", className)}
      aria-label={PRODUCT_NAME}
    >
      <div className="size-[168px] overflow-hidden">
        <BrandMark size={168} className="origin-center scale-[1.22]" />
      </div>
      <p
        aria-hidden
        className="font-display text-[36px] italic leading-[0.9] tracking-tight"
      >
        <span className="block whitespace-nowrap">You can’t</span>
        <span className="block whitespace-nowrap">sit with us.</span>
      </p>
    </div>
  );
}
