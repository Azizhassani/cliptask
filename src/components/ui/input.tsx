import * as React from "react";
import { cn } from "@/lib/utils";

const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type, ...props }, ref) => {
  return (
    <input
      type={type}
      className={cn(
        "flex h-8.5 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1 text-[0.875rem] leading-[1.4] text-[var(--text-primary)] shadow-[inset_0_1px_2px_light-dark(rgba(32,26,21,0.07),rgba(6,4,3,0.35))] placeholder:text-[var(--text-muted)]/70 transition-colors focus-visible:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/60 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-[var(--wax)] aria-[invalid=true]:focus-visible:ring-[var(--wax)]/50",
        className,
      )}
      ref={ref}
      {...props}
    />
  );
});
Input.displayName = "Input";

export { Input };
