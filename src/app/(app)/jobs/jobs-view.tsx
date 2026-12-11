"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Timer,
  Zap,
} from "lucide-react";
import type {
  JobDetailRecord,
  JobsListResponse,
  JobStatus,
  PostStatus,
} from "@/lib/client/types";
import { apiFetch, errorMessage } from "@/lib/client/api";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, buttonClasses } from "@/components/ui/button";
import { Badge, JobStatusPill, PlatformBadge, StatusPill } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { CopyButton, EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatDateTime, relativeTime, truncate } from "@/lib/format";

const FILTERS: Array<{ value: string; label: string }> = [
  { value: "", label: "All jobs" },
  { value: "FAILED", label: "Failed" },
  { value: "PROCESSING", label: "Processing" },
  { value: "QUEUED", label: "Queued" },
  { value: "SCHEDULED", label: "Scheduled" },
  { value: "PUBLISHED", label: "Published" },
  { value: "CANCELLED", label: "Cancelled" },
];

const SUMMARY: Array<{ key: JobStatus; label: string; tone: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: "FAILED", label: "Failed", tone: "text-rose-300", icon: AlertTriangle },
  { key: "PROCESSING", label: "Processing", tone: "text-violet-300", icon: RefreshCw },
  { key: "SCHEDULED", label: "Scheduled", tone: "text-sky-300", icon: Clock },
  { key: "PUBLISHED", label: "Published", tone: "text-emerald-300", icon: CheckCircle2 },
];

const POST_STATUS_LABEL: Partial<Record<PostStatus, string>> = {
  DRAFT: "Draft",
  PENDING_APPROVAL: "Pending approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  SCHEDULED: "Scheduled",
  QUEUED: "Queued",
  PROCESSING: "Processing",
  PUBLISHED: "Published",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
};

export function JobsView({ role }: { role: string }) {
  const searchParams = useSearchParams();
  const toast = useToast();
  const canReview = role !== "VIEWER";
  const isAdmin = role === "ADMIN";

  const [status, setStatus] = React.useState(searchParams.get("status") ?? "");
  const [platform, setPlatform] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [data, setData] = React.useState<JobsListResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [detailId, setDetailId] = React.useState<string | null>(null);
  const [detail, setDetail] = React.useState<JobDetailRecord | null>(null);
  const [detailLoading, setDetailLoading] = React.useState(false);
  const [action, setAction] = React.useState<string | null>(null);

  React.useEffect(() => {
    const next = searchParams.get("status");
    if (next !== null) {
      setStatus(next);
      setPage(1);
    }
  }, [searchParams]);

  const load = React.useCallback(
    async (options: { background?: boolean } = {}) => {
      if (!options.background) setLoading(true);
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (platform) params.set("platform", platform);
      params.set("page", String(page));
      params.set("limit", "15");
      try {
        const result = await apiFetch<JobsListResponse>(`/api/jobs?${params.toString()}`);
        setData(result);
      } catch (error) {
        if (!options.background) {
          toast({ title: "Could not load jobs", description: errorMessage(error), tone: "error" });
        }
      } finally {
        if (!options.background) setLoading(false);
      }
    },
    [status, platform, page, toast],
  );

  React.useEffect(() => {
    void load();
  }, [load]);

  // Keep the monitor live while jobs are in flight.
  React.useEffect(() => {
    const id = window.setInterval(() => void load({ background: true }), 8_000);
    return () => window.clearInterval(id);
  }, [load]);

  const openDetail = React.useCallback(
    async (jobId: string) => {
      setDetailId(jobId);
      setDetail(null);
      setDetailLoading(true);
      try {
        const response = await apiFetch<{ job: JobDetailRecord }>(`/api/jobs/${jobId}`);
        setDetail(response.job);
      } catch (error) {
        toast({ title: "Could not load job", description: errorMessage(error), tone: "error" });
        setDetailId(null);
      } finally {
        setDetailLoading(false);
      }
    },
    [toast],
  );

  async function retry(jobId: string) {
    setAction("retry");
    try {
      const response = await apiFetch<{ outcome: { status: string; error?: string } }>(
        `/api/jobs/${jobId}/retry`,
        { method: "POST" },
      );
      await load({ background: true });
      if (detailId === jobId) {
        const refreshed = await apiFetch<{ job: JobDetailRecord }>(`/api/jobs/${jobId}`);
        setDetail(refreshed.job);
      }
      const ok = response.outcome.status === "published";
      toast({
        title:
          response.outcome.status === "published"
            ? "Retry delivered successfully"
            : response.outcome.status === "retry_scheduled"
              ? "Retry scheduled with backoff"
              : "Retry requested",
        description: response.outcome.error,
        tone: ok ? "success" : response.outcome.status === "failed" ? "error" : "info",
      });
    } catch (error) {
      toast({ title: "Retry failed", description: errorMessage(error), tone: "error" });
    } finally {
      setAction(null);
    }
  }

  async function sweep() {
    setAction("sweep");
    try {
      const response = await apiFetch<{ reclaimed: number; processed: number }>("/api/jobs/sweep", {
        method: "POST",
      });
      await load({ background: true });
      toast({
        title: "Reconciliation sweep complete",
        description: `${response.processed} due job(s) processed · ${response.reclaimed} stale lock(s) reclaimed.`,
        tone: "success",
      });
    } catch (error) {
      toast({ title: "Sweep failed", description: errorMessage(error), tone: "error" });
    } finally {
      setAction(null);
    }
  }

  const counts = data?.counts ?? {};
  const pages = data?.pagination.pages ?? 1;
  const total = data?.pagination.total ?? 0;

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={
          <>
            <Activity className="h-3 w-3 text-violet-300" /> Durable delivery pipeline
          </>
        }
        title="Job monitor"
        description="Every platform delivery is a durable Postgres job with an atomic worker claim, exponential backoff, attempt history and an idempotency key. Nothing is lost if a broker or worker dies."
        actions={
          <>
            <Button variant="secondary" onClick={() => void load()} loading={loading}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
            {isAdmin ? (
              <Button onClick={() => void sweep()} loading={action === "sweep"} disabled={!!action}>
                <Zap className="h-3.5 w-3.5" /> Run sweeper
              </Button>
            ) : null}
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {SUMMARY.map((item) => (
          <button
            key={item.key}
            onClick={() => {
              setStatus(status === item.key ? "" : item.key);
              setPage(1);
            }}
            className={cn(
              "panel flex items-center gap-3 p-4 text-left transition-colors hover:border-white/15",
              status === item.key && "border-violet-400/40",
            )}
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-white/[0.03]">
              <item.icon className={cn("h-4 w-4", item.tone)} />
            </span>
            <div>
              <p className="text-lg font-semibold leading-none tabular-nums text-ink">
                {counts[item.key] ?? 0}
              </p>
              <p className="mt-1 text-[10px] text-faint">{item.label}</p>
            </div>
          </button>
        ))}
      </div>

      <Card className="mb-4 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTERS.map((filter) => (
              <button
                key={filter.value || "all"}
                onClick={() => {
                  setStatus(filter.value);
                  setPage(1);
                }}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[10px] font-medium transition-colors",
                  status === filter.value
                    ? "border-violet-400/40 bg-violet-500/15 text-violet-200"
                    : "border-line bg-white/[0.015] text-faint hover:text-ink",
                )}
              >
                {filter.label}
                {filter.value && counts[filter.value] ? ` · ${counts[filter.value]}` : ""}
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <select
              value={platform}
              onChange={(event) => {
                setPlatform(event.target.value);
                setPage(1);
              }}
              className="h-8 rounded-lg border border-line bg-panel-2/80 px-2 text-[11px] text-ink focus:border-violet-500/50 focus:outline-none"
              aria-label="Filter by platform"
            >
              <option value="">All platforms</option>
              <option value="FACEBOOK">Facebook</option>
              <option value="INSTAGRAM">Instagram</option>
            </select>
            <span className="text-[10px] text-faint">
              {loading && !data ? "Loading…" : `${total} job${total === 1 ? "" : "s"}`}
            </span>
          </div>
        </div>
      </Card>

      {loading && !data ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-[68px] w-full rounded-2xl" />
          ))}
        </div>
      ) : data && data.items.length === 0 ? (
        <EmptyState
          icon={<Activity className="h-4 w-4" />}
          title="No jobs match these filters"
          description="Publish an approved post or clear the status filter to see the full delivery history."
          action={
            <Link href="/posts" className={buttonClasses("secondary", "sm")}>
              Browse posts
            </Link>
          }
        />
      ) : (
        <div className="panel overflow-hidden">
          {data?.items.map((job, index) => (
            <button
              key={job.id}
              onClick={() => void openDetail(job.id)}
              className={cn(
                "group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.025] sm:px-5",
                index !== 0 && "border-t border-line/60",
              )}
            >
              <div className="flex w-16 shrink-0 flex-col items-start gap-1">
                <PlatformBadge platform={job.platform} compact />
                <span className="font-mono text-[9px] text-faint">{job.id.slice(-6)}</span>
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-medium text-ink group-hover:text-violet-200">
                  {job.post?.title ?? "Deleted post"}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <JobStatusPill status={job.status} />
                  <span className="text-[10px] text-faint">
                    attempt {job.attempts}/{job.maxAttempts}
                  </span>
                  <span className="text-[10px] text-faint">
                    {job.status === "PUBLISHED" && job.finishedAt
                      ? `delivered ${relativeTime(job.finishedAt)}`
                      : `run ${relativeTime(job.runAt)}`}
                  </span>
                  {job.nextRetryAt ? (
                    <span className="text-[10px] text-amber-300">retry {relativeTime(job.nextRetryAt)}</span>
                  ) : null}
                </div>
                {job.lastError ? (
                  <p className="mt-1 line-clamp-1 text-[10px] text-rose-300/80">
                    {truncate(job.lastError, 130)}
                  </p>
                ) : null}
              </div>

              <div className="hidden shrink-0 items-center gap-3 md:flex">
                <span className="text-[10px] text-faint">{formatDateTime(job.runAt)}</span>
                <ChevronRight className="h-3.5 w-3.5 text-faint" />
              </div>
            </button>
          ))}
        </div>
      )}

      {pages > 1 ? (
        <div className="mt-4 flex items-center justify-between">
          <p className="text-[10px] text-faint">
            Page {page} of {pages} · {total} total
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
              <ChevronLeft className="h-3.5 w-3.5" /> Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= pages}
              onClick={() => setPage((value) => value + 1)}
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      ) : null}

      <Modal
        open={Boolean(detailId)}
        onClose={() => {
          setDetailId(null);
          setDetail(null);
        }}
        title="Job detail"
        description={detail?.post ? detail.post.title : "Delivery attempt history and idempotency metadata."}
        size="lg"
        footer={
          <>
            {detail?.post ? (
              <Link
                href={`/posts/${detail.post.id}`}
                className={buttonClasses("secondary", "md")}
              >
                Open post
              </Link>
            ) : null}
            {detail && canReview && ["FAILED", "CANCELLED"].includes(detail.status) ? (
              <Button onClick={() => void retry(detail.id)} loading={action === "retry"} disabled={!!action}>
                <RotateCcw className="h-3.5 w-3.5" /> Retry job
              </Button>
            ) : null}
          </>
        }
      >
        {detailLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-28 w-full rounded-xl" />
          </div>
        ) : detail ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <PlatformBadge platform={detail.platform} />
              <JobStatusPill status={detail.status} />
              <Badge tone="neutral">
                {detail.attempts}/{detail.maxAttempts} attempts
              </Badge>
              {detail.post ? <StatusPill status={detail.post.status} /> : null}
              <CopyButton value={detail.id} label="Copy job ID" />
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <Detail label="Run at" value={formatDateTime(detail.runAt)} />
              <Detail label="Next retry" value={detail.nextRetryAt ? formatDateTime(detail.nextRetryAt) : "—"} />
              <Detail label="Started" value={detail.startedAt ? formatDateTime(detail.startedAt) : "—"} />
              <Detail label="Finished" value={detail.finishedAt ? formatDateTime(detail.finishedAt) : "—"} />
              <Detail label="Locked by" value={detail.lockedBy ?? "—"} />
              <Detail label="Queue driver" value={detail.queueDriver} />
              <Detail label="Post version" value={`v${detail.postVersion}`} />
              <Detail label="Simulated failures" value={String(detail.simulateFailures)} />
            </div>

            <div className="rounded-xl border border-line bg-black/20 px-3 py-2.5">
              <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-faint">Idempotency key</p>
              <p className="mt-1 break-all font-mono text-[10px] text-muted">{detail.idempotencyKey}</p>
              <p className="mt-1 text-[9px] leading-relaxed text-faint">
                A duplicate delivery with this key returns the original external post instead of creating a
                second one.
              </p>
            </div>

            {detail.lastError ? (
              <div className="rounded-xl border border-rose-500/25 bg-rose-500/[0.06] px-3 py-2.5">
                <p className="text-[10px] font-medium text-rose-100">
                  {detail.lastErrorCode ? `${detail.lastErrorCode} · ` : ""}
                  {detail.lastError}
                </p>
              </div>
            ) : null}

            {detail.permalink ? (
              <a
                href={detail.permalink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-[11px] text-sky-300 hover:underline"
              >
                <ExternalLink className="h-3 w-3" /> {detail.permalink}
              </a>
            ) : null}

            <div>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-faint">
                Attempt history
              </p>
              {detail.attemptsLog.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line px-3 py-4 text-center text-[11px] text-faint">
                  No attempts recorded yet. The job has not been claimed by a worker.
                </p>
              ) : (
                <ol className="space-y-2">
                  {detail.attemptsLog.map((attempt) => (
                    <li
                      key={attempt.id}
                      className={cn(
                        "rounded-xl border px-3 py-2.5",
                        attempt.status === "SUCCESS"
                          ? "border-emerald-500/20 bg-emerald-500/[0.04]"
                          : "border-rose-500/20 bg-rose-500/[0.04]",
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "flex h-5 w-5 items-center justify-center rounded-full text-[9px]",
                            attempt.status === "SUCCESS"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-rose-500/15 text-rose-300",
                          )}
                        >
                          {attempt.status === "SUCCESS" ? "✓" : "!"}
                        </span>
                        <p className="text-[11px] font-medium text-ink">
                          Attempt {attempt.attemptNumber} · {attempt.status.toLowerCase()}
                        </p>
                        {attempt.errorCode ? <Badge tone="danger">{attempt.errorCode}</Badge> : null}
                        {attempt.retryable ? <Badge tone="warning">retryable</Badge> : null}
                        <span className="ml-auto flex items-center gap-1 text-[9px] text-faint">
                          <Timer className="h-2.5 w-2.5" /> {attempt.durationMs}ms ·{" "}
                          {relativeTime(attempt.createdAt)}
                        </span>
                      </div>
                      {attempt.errorMessage ? (
                        <p className="mt-1.5 text-[10px] leading-relaxed text-rose-200/85">
                          {attempt.errorMessage}
                        </p>
                      ) : null}
                      {attempt.response ? (
                        <pre className="mt-1.5 overflow-x-auto rounded-lg bg-black/30 px-2 py-1.5 font-mono text-[9px] text-faint scroll-thin">
                          {JSON.stringify(attempt.response, null, 2)}
                        </pre>
                      ) : null}
                    </li>
                  ))}
                </ol>
              )}
            </div>

            {detail.post ? (
              <div className="rounded-xl border border-line bg-white/[0.015] px-3 py-2.5">
                <p className="text-[10px] text-muted">
                  Post status <span className="text-ink">{POST_STATUS_LABEL[detail.post.status]}</span> · version{" "}
                  <span className="text-ink">v{detail.post.version}</span> ·{" "}
                  {detail.post.approvedAt
                    ? `approved ${relativeTime(detail.post.approvedAt)}`
                    : "no valid approval"}
                </p>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="flex items-center gap-2 text-[11px] text-faint">
            <PlayCircle className="h-3.5 w-3.5" /> Job unavailable.
          </div>
        )}
      </Modal>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-white/[0.015] px-2.5 py-1.5">
      <p className="text-[9px] uppercase tracking-[0.14em] text-faint">{label}</p>
      <p className="mt-0.5 truncate text-[10px] text-muted">{value}</p>
    </div>
  );
}
