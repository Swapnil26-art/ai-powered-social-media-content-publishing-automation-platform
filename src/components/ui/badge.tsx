"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { STATUS_META, JOB_STATUS_META, PLATFORMS } from "@/lib/constants";
import type { PostStatus, JobStatus, Platform } from "@prisma/client";

type Tone = "neutral" | "info" | "warning" | "success" | "danger" | "active" | "brand";

const TONES: Record<Tone, string> = {
  neutral: "bg-white/[0.05] text-muted border-white/10",
  info: "bg-sky-500/10 text-sky-300 border-sky-500/25",
  warning: "bg-amber-500/10 text-amber-300 border-amber-500/25",
  success: "bg-emerald-500/10 text-emerald-300 border-emerald-500/25",
  danger: "bg-rose-500/10 text-rose-300 border-rose-500/25",
  active: "bg-violet-500/12 text-violet-300 border-violet-500/30",
  brand: "bg-violet-500/10 text-violet-200 border-violet-400/30",
};

const DOTS: Record<Tone, string> = {
  neutral: "bg-zinc-400",
  info: "bg-sky-400",
  warning: "bg-amber-400",
  success: "bg-emerald-400",
  danger: "bg-rose-400",
  active: "bg-violet-400",
  brand: "bg-violet-400",
};

export function Badge({
  tone = "neutral",
  dot = false,
  className,
  ...props
}: React.ComponentProps<"span"> & { tone?: Tone; dot?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-5 whitespace-nowrap",
        TONES[tone],
        className,
      )}
      {...props}
    >
      {dot ? <span className={cn("h-1.5 w-1.5 rounded-full", DOTS[tone])} /> : null}
      {props.children}
    </span>
  );
}

export function StatusPill({ status, dot = true }: { status: PostStatus; dot?: boolean }) {
  const meta = STATUS_META[status] ?? { label: status, tone: "neutral" as Tone };
  return (
    <Badge tone={meta.tone as Tone} dot={dot}>
      {meta.label}
    </Badge>
  );
}

export function JobStatusPill({ status }: { status: JobStatus | string }) {
  const meta = JOB_STATUS_META[status] ?? { label: status, tone: "neutral" as Tone };
  return (
    <Badge tone={meta.tone as Tone} dot>
      {meta.label}
    </Badge>
  );
}

export function PlatformBadge({ platform, compact = false }: { platform: Platform; compact?: boolean }) {
  const meta = PLATFORMS[platform];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white/[0.03] px-2 py-0.5 text-[10px] font-medium text-muted"
      title={meta.label}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: meta.color }}
        aria-hidden
      />
      {compact ? (platform === "FACEBOOK" ? "FB" : "IG") : meta.label}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: "block" | "warn" | "info" }) {
  const map = {
    block: { tone: "danger" as Tone, label: "Blocker" },
    warn: { tone: "warning" as Tone, label: "Warning" },
    info: { tone: "info" as Tone, label: "Info" },
  };
  return <Badge tone={map[severity].tone}>{map[severity].label}</Badge>;
}
