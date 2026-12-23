import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
    icon,
    title,
    description,
    action,
    className,
}: {
    icon: ReactNode;
    title: string;
    description: string;
    action?: ReactNode;
    className?: string;
}) {
    return (
        <div
            className={cn(
                "flex flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.1] bg-[#0b0b0f]/70 px-6 py-12 text-center",
                className,
            )}
        >
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.09] bg-[#131318] text-[#a1a1aa]">
                {icon}
            </div>
            <h3 className="text-sm font-semibold text-[#f4f4f5]">{title}</h3>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[#a1a1aa]">{description}</p>
            {action && <div className="mt-5">{action}</div>}
        </div>
    );
}
