"use client";

import * as React from "react";
import { Check, Minus, X, Timer, Cpu, ChevronDown } from "lucide-react";
import type { AiStep } from "@/lib/client/types";
import { cn } from "@/lib/cn";

export function AiTrace({
  steps,
  provider,
  model,
  latencyMs,
  tokens,
  offline,
  degraded,
  defaultOpen = false,
}: {
  steps: AiStep[];
  provider: string;
  model: string;
  latencyMs: number;
  tokens?: number;
  offline?: boolean;
  degraded?: boolean;
  defaultOpen?: boolean;
}) {
  return (
    <details open={defaultOpen} className="group rounded-2xl border border-line bg-white/[0.015]">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-violet-400/25 bg-violet-500/10">
          <Cpu className="h-3.5 w-3.5 text-violet-300" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-ink">AI orchestration trace</span>
            <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[9px] text-muted">
              {provider}/{model}
            </span>
            {offline ? (
              <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[9px] text-amber-300">offline</span>
            ) : degraded ? (
              <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[9px] text-amber-300">degraded</span>
            ) : null}
          </span>
          <span className="mt-0.5 block text-[9px] text-faint">
            {steps.length} nodes · {(latencyMs / 1000).toFixed(2)}s
            {tokens ? ` · ${tokens} tokens` : ""}
          </span>
        </span>
        <ChevronDown className="h-3.5 w-3.5 text-faint transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-line/70 px-4 py-3">
        <ol className="space-y-2.5">
          {steps.map((step, index) => (
            <li key={`${step.id}-${index}`} className="flex gap-2.5">
              <span
                className={cn(
                  "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full",
                  step.status === "ok"
                    ? "bg-emerald-500/15 text-emerald-300"
                    : step.status === "failed"
                      ? "bg-rose-500/15 text-rose-300"
                      : "bg-white/[0.06] text-faint",
                )}
              >
                {step.status === "ok" ? (
                  <Check className="h-2.5 w-2.5" />
                ) : step.status === "failed" ? (
                  <X className="h-2.5 w-2.5" />
                ) : (
                  <Minus className="h-2.5 w-2.5" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-[10px] font-medium text-ink">{step.label}</p>
                  {step.durationMs ? (
                    <span className="flex shrink-0 items-center gap-1 text-[9px] text-faint">
                      <Timer className="h-2.5 w-2.5" /> {step.durationMs}ms
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 text-[10px] leading-relaxed text-muted">{step.summary}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </details>
  );
}
