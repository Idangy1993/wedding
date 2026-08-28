import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium tracking-wide",
  {
    variants: {
      variant: {
        default: "border-transparent bg-ink text-canvas",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        outline: "border-border text-ink-muted",
        inbox: "border-border text-ink-muted",
        invite: "border-transparent bg-oxide/15 text-oxide",
        maybe: "border-transparent bg-secondary text-ink-muted",
        exclude: "border-transparent bg-danger/10 text-danger",
        success: "border-transparent bg-success/15 text-success",
        danger: "border-transparent bg-danger/15 text-danger",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Badge({
  className,
  variant,
  ...props
}: HTMLAttributes<HTMLDivElement> & VariantProps<typeof badgeVariants>) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
