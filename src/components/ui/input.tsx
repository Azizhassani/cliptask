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
        "flex h-9 w-full rounded-lg border border-white/10 bg-[#0a0b0f] px-3 py-1.5 text-sm text-[#f3f4f6] placeholder:text-[#8e93a4]/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b5cf6] focus-visible:border-[#8b5cf6]/60 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-red-500/60",
        className,
      )}
      ref={ref}
      {...props}
    />
  );
});
Input.displayName = "Input";

export { Input };
