"use client";

import * as React from "react";
import { ShieldCheck, ShieldAlert, Info, AlertTriangle, RefreshCw, Quote } from "lucide-react";
import type { ComplianceReport } from "@/lib/client/types";
import { ScoreRing } from "@/components/ui/misc";
import { Badge, SeverityBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/format";

export function CompliancePanel({
  report,
  onRecheck,
  rechecking = false,
  compact = false,
}: {
  report: ComplianceReport | null;
  onRecheck?: () => void;
  rechecking?: boolean;
  compact?: boolean;
}) {
  if (!report) {
    return (
      <div className="rounded-2xl border border-dashed border-line p-4">
        <p className="text-[11px] text-faint">Run a check to see claim-level findings.</p>
      </div>
    );
  }

  const blocked = report.findings.filter((f) => f.severity === "block");
  const warnings = report.findings.filter((f) => f.severity === "warn");
  const infos = report.findings.filter((f) => f.severity === "info");

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4">
        <ScoreRing score={report.score} size={compact ? 48 : 60} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {report.passed ? (
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
            )}
            <p className="text-xs font-semibold text-ink">
              {report.passed ? "Ready for approval" : `${blocked.length} blocking issue${blocked.length === 1 ? "" : "s"}`}
            </p>
          </div>
          <p className="mt-0.5 text-[10px] text-muted">
            Brand score {report.score}/100 · {report.stats.wordCount} words · {report.stats.hashtagCount} hashtags ·{" "}
            {report.stats.readingTimeSec}s read
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge tone="danger">{blocked.length} blockers</Badge>
            <Badge tone="warning">{warnings.length} warnings</Badge>
            <Badge tone="info">{infos.length} info</Badge>
          </div>
        </div>
        {onRecheck ? (
          <Button variant="ghost" size="icon" onClick={onRecheck} disabled={rechecking} aria-label="Re-run checks">
            <RefreshCw className={cn("h-3.5 w-3.5", rechecking && "animate-spin")} />
          </Button>
        ) : null}
      </div>

      {report.findings.length === 0 ? (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] px-3 py-2.5">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <p className="text-[11px] leading-relaxed text-emerald-100">
            No claim risks detected. Guarantees, unsupported statistics, banned phrases and platform limits are
            all clear.
          </p>
        </div>
      ) : (
        <div className="space-y-1.5">
          {[...blocked, ...warnings, ...infos].map((finding) => (
            <div
              key={finding.id}
              className={cn(
                "rounded-xl border px-3 py-2.5",
                finding.severity === "block"
                  ? "border-rose-500/25 bg-rose-500/[0.055]"
                  : finding.severity === "warn"
                    ? "border-amber-500/20 bg-amber-500/[0.045]"
                    : "border-line bg-white/[0.02]",
              )}
            >
              <div className="flex items-start gap-2">
                <span className="mt-0.5 shrink-0">
                  {finding.severity === "block" ? (
                    <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
                  ) : finding.severity === "warn" ? (
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                  ) : (
                    <Info className="h-3.5 w-3.5 text-sky-400" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-[11px] font-medium text-ink">{finding.title}</p>
                    <SeverityBadge severity={finding.severity} />
                    {finding.platform ? (
                      <span className="text-[9px] text-faint">{finding.platform === "FACEBOOK" ? "Facebook" : "Instagram"}</span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-[10px] leading-relaxed text-muted">{finding.detail}</p>
                  {finding.match ? (
                    <p className="mt-1.5 flex items-center gap-1 text-[10px] text-rose-200/90">
                      <Quote className="h-2.5 w-2.5 shrink-0" />
                      <code className="rounded bg-black/30 px-1 py-0.5 font-mono text-[10px]">{finding.match}</code>
                    </p>
                  ) : null}
                  {finding.suggestion ? (
                    <p className="mt-1 text-[10px] italic text-faint">Fix: {finding.suggestion}</p>
                  ) : null}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="text-[9px] text-faint">
        Deterministic rule engine checked against workspace brand facts. Last run {relativeTime(report.checkedAt)}.
      </p>
    </div>
  );
}
