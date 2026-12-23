import { AlertTriangle } from "lucide-react";

export function SetupBanner({
  missing,
}: {
  missing: string[];
}) {
  if (missing.length === 0) return null;

  return (
    <div className="rounded-xl border border-[#f59e0b]/25 bg-[#f59e0b]/[0.06] p-4">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#f59e0b]/25 bg-[#f59e0b]/10 text-[#fcd34d]">
          <AlertTriangle className="h-3.5 w-3.5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-[#fde68a]">
            Local configuration required to enable live data
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#d4d4d8]/80">
            Copy <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[11px] text-[#f4f4f5]">.env.example</code> to{" "}
            <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[11px] text-[#f4f4f5]">.env</code> and configure:{" "}
            <span className="font-mono text-[11px] text-[#fde68a]">
              {missing.join(", ")}
            </span>
            . Dashboard metrics remain real and will populate once connected.
          </p>
        </div>
      </div>
    </div>
  );
}
