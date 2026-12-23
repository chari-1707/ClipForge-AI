import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide whitespace-nowrap",
    {
        variants: {
            variant: {
                neutral: "border-white/[0.09] bg-white/[0.04] text-[#d4d4d8]",
                accent: "border-[#3b82f6]/30 bg-[#3b82f6]/12 text-[#93c5fd]",
                success: "border-[#10b981]/25 bg-[#10b981]/10 text-[#6ee7b7]",
                warning: "border-[#f59e0b]/25 bg-[#f59e0b]/10 text-[#fcd34d]",
                danger: "border-[#ef4444]/25 bg-[#ef4444]/10 text-[#fca5a5]",
                outline: "border-white/[0.12] bg-transparent text-[#a1a1aa]",
            },
        },
        defaultVariants: {
            variant: "neutral",
        },
    },
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
    return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
