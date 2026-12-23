import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090b] disabled:pointer-events-none disabled:opacity-50 cursor-pointer select-none",
    {
        variants: {
            variant: {
                default: "bg-[#f4f4f5] text-[#09090b] hover:bg-white shadow-[0_1px_0_rgba(255,255,255,0.2)_inset]",
                accent: "bg-[#3b82f6] text-white hover:bg-[#60a5fa] shadow-[0_1px_0_rgba(255,255,255,0.2)_inset,0_8px_24px_-8px_rgba(59,130,246,0.55)]",
                secondary:
                    "bg-[#16161c] text-[#f4f4f5] border border-white/[0.09] hover:bg-[#1e1e26] hover:border-white/[0.16]",
                ghost: "text-[#a1a1aa] hover:text-[#f4f4f5] hover:bg-white/[0.06]",
                outline:
                    "border border-white/[0.12] bg-transparent text-[#f4f4f5] hover:bg-white/[0.05] hover:border-white/[0.2]",
                destructive: "bg-[#ef4444]/15 text-[#fca5a5] border border-[#ef4444]/25 hover:bg-[#ef4444]/25",
            },
            size: {
                sm: "h-8 px-3 text-xs rounded-md",
                md: "h-9 px-4 text-sm",
                lg: "h-11 px-6 text-sm rounded-xl",
                icon: "h-9 w-9 p-0",
            },
        },
        defaultVariants: {
            variant: "default",
            size: "md",
        },
    },
);

export interface ButtonProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
    asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, variant, size, asChild = false, ...props }, ref) => {
        const Comp = asChild ? Slot.Root : "button";
        return <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
    },
);
Button.displayName = "Button";

export { buttonVariants };
