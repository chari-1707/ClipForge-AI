import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function MetricCard({
  label,
  value,
  sublabel,
  icon,
  className,
}: {
  label: string;
  value: string;
  sublabel: string;
  icon: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "studio-card studio-card-hover rounded-xl p-5",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#a1a1aa]">{label}</span>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.07] bg-white/[0.03] text-[#a1a1aa]">
          {icon}
        </span>
      </div>
      <div className="mt-4 font-mono text-2xl font-semibold tracking-tight tabular-nums text-[#f4f4f5] sm:text-[28px]">
        {value}
      </div>
      <p className="mt-1.5 text-[11px] text-[#71717a]">{sublabel}</p>
    </div>
  );
}
