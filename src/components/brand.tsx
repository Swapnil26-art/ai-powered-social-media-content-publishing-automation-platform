import { cn } from "@/lib/cn";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      className={cn("h-9 w-9", className)}
      aria-hidden
    >
      <defs>
        <linearGradient id="cadence-grad" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#a78bfa" />
          <stop offset="0.55" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="38" height="38" rx="11" fill="#0d0f18" stroke="url(#cadence-grad)" strokeOpacity="0.55" />
      <path d="M11 26.5C11 19.6 16.6 14 23.5 14" stroke="url(#cadence-grad)" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M16.5 30C16.5 22.5 22.5 16.5 30 16.5" stroke="url(#cadence-grad)" strokeWidth="2.4" strokeLinecap="round" opacity="0.65" />
      <circle cx="13.5" cy="28.5" r="2.6" fill="#a78bfa" />
      <circle cx="27.5" cy="14.5" r="1.7" fill="#22d3ee" />
    </svg>
  );
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark />
      {compact ? null : (
        <span className="leading-none">
          <span className="block text-[15px] font-semibold tracking-[-0.02em] text-ink">Cadence</span>
          <span className="mt-1 block text-[9px] font-medium uppercase tracking-[0.24em] text-faint">
            AI social suite
          </span>
        </span>
      )}
    </span>
  );
}
