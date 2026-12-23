import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("h-7 w-7 shrink-0", className)}
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="8"
        fill="#111116"
        stroke="rgba(255,255,255,0.14)"
      />
      <path
        d="M9 10.5C9 9.67157 9.67157 9 10.5 9H16.5L13.5 14.5H9V10.5Z"
        fill="#F4F4F5"
      />
      <path
        d="M17.5 9H21.5C22.3284 9 23 9.67157 23 10.5V14.5H15.5L17.5 9Z"
        fill="#3B82F6"
      />
      <path
        d="M9 17.5H23V21.5C23 22.3284 22.3284 23 21.5 23H10.5C9.67157 23 9 22.3284 9 21.5V17.5Z"
        fill="#F4F4F5"
        fillOpacity="0.92"
      />
      <rect x="11.5" y="19.3" width="6" height="1.8" rx="0.9" fill="#09090B" />
      <rect x="19" y="19.3" width="2" height="1.8" rx="0.9" fill="#3B82F6" />
    </svg>
  );
}

export function Logo({
  className,
  showBadge = false,
}: {
  className?: string;
  showBadge?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="flex items-center gap-2">
        <span className="text-[15px] font-semibold tracking-[-0.02em] text-[#f4f4f5]">
          ClipForge
        </span>
        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#71717a]">
          AI
        </span>
        {showBadge && (
          <span className="rounded border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-[#a1a1aa]">
            STUDIO
          </span>
        )}
      </span>
    </span>
  );
}
