import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "tabular-nums inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.75rem] font-medium leading-tight transition-colors",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--accent-soft)] text-[var(--accent-bright)]",
        secondary:
          "bg-[var(--bg-subtle)] text-[var(--text-muted)]",
        outline:
          "border border-[var(--border-subtle)] text-[var(--text-muted)]",
        sage: "bg-[var(--sage-soft)] text-[var(--sage)]",
        wax: "bg-[var(--wax-soft)] text-[var(--wax)]",
      },
    },
    defaultVariants: {
      variant: "secondary",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
