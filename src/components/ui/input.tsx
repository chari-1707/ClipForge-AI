import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
    ({ className, type, ...props }, ref) => (
        <input
            ref={ref}
            type={type}
            className={cn(
                "flex h-9 w-full rounded-lg border border-white/[0.1] bg-[#0a0a0e] px-3 py-1.5 text-sm text-[#f4f4f5] placeholder:text-[#71717a] transition-colors focus-visible:outline-none focus-visible:border-[#3b82f6]/60 focus-visible:ring-2 focus-visible:ring-[#3b82f6]/20 disabled:cursor-not-allowed disabled:opacity-50",
                className,
            )}
            {...props}
        />
    ),
);
Input.displayName = "Input";
