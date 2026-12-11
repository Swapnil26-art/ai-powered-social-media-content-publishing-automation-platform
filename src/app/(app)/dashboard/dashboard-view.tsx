"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  FileText,
  Plus,
  RefreshCw,
  Sparkles,
  Activity,
  CircleDot,
  ChevronRight,
  Clock,
} from "lucide-react";
import type { DashboardData, PostStatus } from "@/lib/client/types";
import { apiFetch } from "@/lib/client/api";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle, SectionLabel } from "@/components/ui/card";
import { Button, buttonClasses } from "@/components/ui/button";
import { Badge, PlatformBadge, StatusPill } from "@/components/ui/badge";
import { ScoreRing } from "@/components/ui/misc";
import { MetricDelta } from "@/components/ui/misc";
import { cn } from "@/lib/cn";
import { formatCount, relativeTime, truncate } from "@/lib/format";

const PIPELINE: Array<{ key: PostStatus; label: string; color: string }> = [
  { key: "DRAFT", label: "Draft", color: "#525a70" },
  { key: "PENDING_APPROVAL", label: "Pending", color: "#fbbf24" },
  { key: "APPROVED", label: "Approved", color: "#60a5fa" },
  { key: "SCHEDULED", label: "Scheduled", color: "#818cf8" },
  { key: "QUEUED", label: "Queued", color: "#a78bfa" },
  { key: "PROCESSING", label: "Processing", color: "#c084fc" },
  { key: "PUBLISHED", label: "Published", color: "#34d399" },
  { key: "FAILED", label: "Failed", color: "#fb7185" },
  { key: "REJECTED", label: "Rejected", color: "#f87171" },
  { key: "CANCELLED", label: "Cancelled", color: "#64748b" },
];

const ACTION_LABELS: Record<string, string> = {
  "post.created": "created a post",
  "post.updated": "edited a post",
  "post.edited_and_approval_revoked": "edited an approved post",
  "post.submitted": "submitted for approval",
  "post.approved": "approved a post",
  "post.rejected": "rejected a post",
  "post.queued": "queued a post",
  "post.scheduled": "scheduled a post",
  "post.cancelled": "cancelled a post",
  "post.duplicated": "duplicated a post",
  "post.deleted": "deleted a post",
  "job.published": "published a job",
  "job.failed": "job failed",
  "job.retry_scheduled": "scheduled a retry",
  "job.retry_requested": "retried a job",
  "workspace.updated": "updated brand settings",
  "auth.login": "signed in",
  "demo.reset": "restored demo data",
};

export function DashboardView({
  initial,
  user,
}: {
  initial: DashboardData;
  user: { name: string; role: string; workspace: string };
}) {
  const [data, setData] = React.useState(initial);
  const [refreshing, setRefreshing] = React.useState(false);
  const [lastUpdated, setLastUpdated] = React.useState(Date.now());

  const refresh = React.useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    try {
      const next = await apiFetch<DashboardData>("/api/stats");
      setData(next);
      setLastUpdated(Date.now());
    } catch {
      /* keep last good snapshot */
    } finally {
      if (showSpinner) setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    const id = window.setInterval(() => void refresh(), 8000);
    return () => window.clearInterval(id);
  }, [refresh]);

  const firstName = user.name.split(" ")[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const nextScheduled = data.upcoming[0] ?? null;
  const pipelineTotal = PIPELINE.reduce((sum, p) => sum + (data.statusCounts[p.key] ?? 0), 0);

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={
          <>
            <span className="relative flex h-1.5 w-1.5 text-emerald-400">
              <span className="dot-live h-1.5 w-1.5 rounded-full bg-emerald-400" />
            </span>
            {user.workspace} · live operations
          </>
        }
        title={
          <>
            {greeting}, {firstName}
          </>
        }
        description="Everything moving through generation, review, scheduling and delivery right now."
        actions={
          <>
            <span className="hidden text-[10px] text-faint sm:block">
              synced {relativeTime(new Date(lastUpdated))}
            </span>
            <Button variant="secondary" size="md" onClick={() => void refresh(true)}>
              <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
              Refresh
            </Button>
            <Link href="/compose" className={buttonClasses("primary", "md")}>
              <Sparkles className="h-3.5 w-3.5" />
              Generate post
            </Link>
          </>
        }
      />

      {data.totals.failedJobs > 0 ? (
        <Link
          href="/jobs?status=FAILED"
          className="mb-5 flex items-center gap-3 rounded-2xl border border-rose-500/25 bg-rose-500/[0.06] px-4 py-3 transition-colors hover:bg-rose-500/[0.1]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" />
          <p className="flex-1 text-xs text-rose-100">
            <span className="font-semibold">{data.totals.failedJobs} failed job{data.totals.failedJobs === 1 ? "" : "s"}</span>{" "}
            exhausted the retry budget. Inspect the attempt log or retry from the job monitor.
          </p>
          <ChevronRight className="h-4 w-4 text-rose-300" />
        </Link>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <KpiCard
          label="Total posts"
          value={data.totals.posts}
          icon={FileText}
          accent="violet"
          hint={`${data.totals.drafts} drafts · ${data.totals.pendingApproval} pending`}
        />
        <KpiCard
          label="Scheduled"
          value={data.totals.scheduled}
          icon={CalendarClock}
          accent="sky"
          hint={
            nextScheduled?.scheduledAt
              ? `next ${relativeTime(nextScheduled.scheduledAt)}`
              : "nothing in the calendar"
          }
        />
        <KpiCard
          label="Published"
          value={data.totals.published}
          icon={CheckCircle2}
          accent="emerald"
          hint={`${data.weekly.published} this week`}
          delta={data.weekly.changePct}
        />
        <KpiCard
          label="Failed jobs"
          value={data.totals.failedJobs}
          icon={AlertTriangle}
          accent={data.totals.failedJobs ? "rose" : "neutral"}
          hint={data.totals.failedJobs ? "retry available" : "all deliveries healthy"}
        />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Publishing pipeline</CardTitle>
              <p className="mt-1 text-[11px] text-muted">
                {pipelineTotal} posts across the lifecycle · {data.totals.activeJobs} jobs in flight
              </p>
            </div>
            <Badge tone="brand" dot>
              Human-in-the-loop
            </Badge>
          </CardHeader>
          <CardContent>
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/[0.04]">
              {PIPELINE.map((segment) => {
                const count = data.statusCounts[segment.key] ?? 0;
                if (!count || !pipelineTotal) return null;
                return (
                  <div
                    key={segment.key}
                    title={`${segment.label}: ${count}`}
                    className="h-full transition-all duration-500 first:rounded-l-full last:rounded-r-full"
                    style={{
                      width: `${(count / pipelineTotal) * 100}%`,
                      backgroundColor: segment.color,
                      minWidth: 4,
                    }}
                  />
                );
              })}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3 lg:grid-cols-5">
              {PIPELINE.map((segment) => (
                <div key={segment.key} className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 shrink-0 rounded-[3px]"
                    style={{ backgroundColor: segment.color }}
                  />
                  <span className="flex-1 truncate text-[11px] text-muted">{segment.label}</span>
                  <span className="text-[11px] font-medium tabular-nums text-ink">
                    {data.statusCounts[segment.key] ?? 0}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-5 grid gap-3 border-t border-line/70 pt-4 sm:grid-cols-3">
              <MiniMetric
                label="Awaiting approval"
                value={data.totals.pendingApproval}
                hint="blocked until reviewed"
                href="/posts?status=PENDING_APPROVAL"
              />
              <MiniMetric
                label="Processing now"
                value={data.totals.inFlight}
                hint="locked by a worker"
                href="/jobs?status=PROCESSING"
              />
              <MiniMetric
                label="Published this week"
                value={data.weekly.published}
                hint={`vs ${data.weekly.previous} last week`}
                href="/posts?status=PUBLISHED"
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Publishing activity</CardTitle>
              <p className="mt-1 text-[11px] text-muted">Last 14 days</p>
            </div>
            <MetricDelta value={data.weekly.changePct} />
          </CardHeader>
          <CardContent>
            <TrendChart data={data.trend} />
            <div className="mt-4 flex items-center justify-between border-t border-line/70 pt-3 text-[11px]">
              <span className="text-muted">
                <span className="font-semibold text-ink">{data.weekly.published}</span> deliveries this week
              </span>
              <Link href="/posts?status=PUBLISHED" className="flex items-center gap-1 text-violet-300 hover:text-violet-200">
                History <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Recent posts</CardTitle>
              <p className="mt-1 text-[11px] text-muted">Most recently updated content</p>
            </div>
            <Link href="/posts" className="flex items-center gap-1 text-[11px] text-violet-300 hover:text-violet-200">
              All posts <ArrowUpRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent className="px-0 pb-2 pt-3">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left">
                <thead>
                  <tr className="border-b border-line/70 text-[9px] uppercase tracking-[0.16em] text-faint">
                    <th className="px-5 pb-2 font-medium">Post</th>
                    <th className="px-2 pb-2 font-medium">Status</th>
                    <th className="px-2 pb-2 font-medium">Score</th>
                    <th className="px-2 pb-2 font-medium">Delivery</th>
                    <th className="px-5 pb-2 text-right font-medium">Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentPosts.map((post) => (
                    <tr key={post.id} className="table-row-hover group cursor-pointer border-b border-line/40 last:border-0">
                      <td className="px-5 py-2.5">
                        <Link href={`/posts/${post.id}`} className="block min-w-0">
                          <span className="block truncate text-[12px] font-medium text-ink group-hover:text-violet-200">
                            {truncate(post.title, 58)}
                          </span>
                          <span className="mt-1 flex items-center gap-1.5">
                            {post.platforms.map((p) => (
                              <PlatformBadge key={p} platform={p} compact />
                            ))}
                            <span className="text-[10px] text-faint">{post.hashtags.length} hashtags</span>
                          </span>
                        </Link>
                      </td>
                      <td className="px-2 py-2.5">
                        <StatusPill status={post.status} />
                      </td>
                      <td className="px-2 py-2.5">
                        <span
                          className={cn(
                            "text-[11px] font-semibold tabular-nums",
                            post.blockingIssues
                              ? "text-rose-300"
                              : post.complianceScore >= 85
                                ? "text-emerald-300"
                                : "text-amber-300",
                          )}
                        >
                          {post.complianceScore}
                        </span>
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="flex items-center gap-1">
                          {post.jobs.length ? (
                            post.jobs.map((job) => (
                              <span
                                key={job.id}
                                title={`${job.platform}: ${job.status} (attempt ${job.attempts}/${job.maxAttempts})`}
                                className={cn(
                                  "h-1.5 w-1.5 rounded-full",
                                  job.status === "PUBLISHED"
                                    ? "bg-emerald-400"
                                    : job.status === "FAILED"
                                      ? "bg-rose-400"
                                      : job.status === "PROCESSING"
                                        ? "bg-violet-400 animate-pulse"
                                        : "bg-sky-400/60",
                                )}
                              />
                            ))
                          ) : (
                            <span className="text-[10px] text-faint">—</span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-2.5 text-right text-[10px] text-faint">
                        {relativeTime(post.updatedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Job monitor</CardTitle>
                <p className="mt-1 text-[11px] text-muted">Latest delivery attempts</p>
              </div>
              <Activity className="h-4 w-4 text-violet-300" />
            </CardHeader>
            <CardContent className="space-y-2.5 pt-3">
              {data.recentJobs.length === 0 ? (
                <p className="text-[11px] text-faint">No jobs yet. Approve and publish a post to start.</p>
              ) : (
                data.recentJobs.slice(0, 5).map((job) => (
                  <Link
                    key={job.id}
                    href={`/jobs?job=${job.id}`}
                    className="flex items-start gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-white/[0.03]"
                  >
                    <span
                      className={cn(
                        "mt-1 h-1.5 w-1.5 shrink-0 rounded-full",
                        job.status === "PUBLISHED"
                          ? "bg-emerald-400"
                          : job.status === "FAILED"
                            ? "bg-rose-400"
                            : job.status === "PROCESSING"
                              ? "bg-violet-400 animate-pulse"
                              : "bg-sky-400",
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="text-[10px] font-medium uppercase tracking-wide text-faint">
                          {job.platform === "FACEBOOK" ? "Facebook" : "Instagram"}
                        </span>
                        <span className="text-[10px] text-faint">·</span>
                        <span className="text-[10px] text-faint">
                          attempt {job.attempts}
                        </span>
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] text-ink">
                        {truncate(job.post.title, 38)}
                      </span>
                      {job.lastError ? (
                        <span className="mt-0.5 block truncate text-[10px] text-rose-300/80">
                          {job.lastError}
                        </span>
                      ) : null}
                    </span>
                    <span className="shrink-0 text-[9px] text-faint">{relativeTime(job.updatedAt)}</span>
                  </Link>
                ))
              )}
              <Link
                href="/jobs"
                className="flex items-center justify-center gap-1 rounded-lg border border-line py-2 text-[10px] text-muted transition-colors hover:text-ink"
              >
                Open job monitor <ChevronRight className="h-3 w-3" />
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Upcoming</CardTitle>
                <p className="mt-1 text-[11px] text-muted">Scheduled from the queue</p>
              </div>
              <Clock className="h-4 w-4 text-sky-300" />
            </CardHeader>
            <CardContent className="space-y-2 pt-3">
              {data.upcoming.length === 0 ? (
                <p className="text-[11px] text-faint">No upcoming posts. Schedule one from an approved post.</p>
              ) : (
                data.upcoming.map((post) => (
                  <Link
                    key={post.id}
                    href={`/posts/${post.id}`}
                    className="block rounded-xl border border-line bg-white/[0.015] px-3 py-2 transition-colors hover:border-sky-400/30"
                  >
                    <p className="truncate text-[11px] font-medium text-ink">{post.title}</p>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-[10px] text-sky-300">
                        {post.scheduledAt ? relativeTime(post.scheduledAt) : "—"}
                      </span>
                      <div className="flex gap-1">
                        {post.platforms.map((p) => (
                          <PlatformBadge key={p} platform={p} compact />
                        ))}
                      </div>
                    </div>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Audit trail</CardTitle>
              <p className="mt-1 text-[11px] text-muted">Every action is attributed and timestamped</p>
            </div>
            <CircleDot className="h-4 w-4 text-faint" />
          </CardHeader>
          <CardContent className="pt-2">
            <ol className="relative space-y-3.5 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-line">
              {data.activity.slice(0, 6).map((entry) => (
                <li key={entry.id} className="relative flex gap-3 pl-0">
                  <span className="relative z-10 mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full border-2 border-canvas bg-violet-400/80" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] text-ink">
                      <span className="font-medium">{entry.actor?.name ?? "System"}</span>{" "}
                      <span className="text-muted">
                        {ACTION_LABELS[entry.action] ?? entry.action.replace(/[._]/g, " ")}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[10px] text-faint">{relativeTime(entry.createdAt)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>AI usage · 30 days</CardTitle>
              <p className="mt-1 text-[11px] text-muted">Persisted runs with step traces</p>
            </div>
            <Sparkles className="h-4 w-4 text-violet-300" />
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 gap-2">
              <StatBlock label="Runs" value={formatCount(data.ai.runs30d)} />
              <StatBlock label="Avg latency" value={`${(data.ai.avgLatencyMs / 1000).toFixed(1)}s`} />
              <StatBlock label="Tokens" value={formatCount(data.ai.tokens)} />
            </div>
            <Link
              href="/settings"
              className="mt-4 flex items-center justify-between rounded-xl border border-line bg-white/[0.02] px-3 py-2 text-[10px] text-muted transition-colors hover:text-ink"
            >
              Provider & queue configuration
              <ChevronRight className="h-3 w-3" />
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  icon: Icon,
  accent,
  hint,
  delta,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  accent: "violet" | "sky" | "emerald" | "rose" | "neutral";
  hint: string;
  delta?: number;
}) {
  const accents: Record<string, string> = {
    violet: "border-violet-400/25 bg-violet-500/10 text-violet-300",
    sky: "border-sky-400/25 bg-sky-500/10 text-sky-300",
    emerald: "border-emerald-400/25 bg-emerald-500/10 text-emerald-300",
    rose: "border-rose-400/25 bg-rose-500/10 text-rose-300",
    neutral: "border-line bg-white/[0.03] text-muted",
  };
  return (
    <Card className="group relative overflow-hidden p-4 transition-transform duration-200 hover:-translate-y-0.5">
      <div className="flex items-start justify-between">
        <SectionLabel>{label}</SectionLabel>
        <span className={cn("flex h-7 w-7 items-center justify-center rounded-lg border", accents[accent])}>
          <Icon className="h-3.5 w-3.5" />
        </span>
      </div>
      <div className="mt-3 flex items-end gap-2">
        <span className="text-[28px] font-semibold leading-none tracking-[-0.03em] text-ink tabular-nums">
          {value}
        </span>
        {delta !== undefined ? <MetricDelta value={delta} /> : null}
      </div>
      <p className="mt-2 text-[10px] text-faint">{hint}</p>
    </Card>
  );
}

function MiniMetric({ label, value, hint, href }: { label: string; value: number; hint: string; href: string }) {
  return (
    <Link
      href={href}
      className="rounded-xl border border-line bg-white/[0.015] px-3 py-2.5 transition-colors hover:border-white/15"
    >
      <p className="text-[10px] text-faint">{label}</p>
      <p className="mt-1 text-lg font-semibold leading-none text-ink tabular-nums">{value}</p>
      <p className="mt-1 text-[9px] text-faint">{hint}</p>
    </Link>
  );
}

function StatBlock({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-white/[0.015] px-2.5 py-2">
      <p className="text-[9px] uppercase tracking-wide text-faint">{label}</p>
      <p className="mt-1 text-sm font-semibold text-ink tabular-nums">{value}</p>
    </div>
  );
}

function TrendChart({ data }: { data: Array<{ day: string; count: number }> }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <div className="flex h-28 items-end gap-1.5">
      {data.map((point, index) => {
        const height = Math.max(4, (point.count / max) * 100);
        const isToday = index === data.length - 1;
        return (
          <div key={point.day} className="group flex h-full flex-1 flex-col justify-end">
            <div className="relative flex flex-1 items-end">
              <div
                className={cn(
                  "w-full rounded-[3px] transition-all duration-300",
                  isToday
                    ? "bg-gradient-to-t from-violet-600 to-violet-300"
                    : point.count
                      ? "bg-gradient-to-t from-violet-600/60 to-violet-400/70"
                      : "bg-white/[0.045]",
                )}
                style={{ height: `${height}%` }}
                title={`${point.day}: ${point.count} published`}
              />
            </div>
            <span className="mt-1.5 h-3 text-center text-[8px] text-faint">
              {index % 3 === 0 || isToday
                ? new Date(`${point.day}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short" })
                : ""}
            </span>
          </div>
        );
      })}
    </div>
  );
}
