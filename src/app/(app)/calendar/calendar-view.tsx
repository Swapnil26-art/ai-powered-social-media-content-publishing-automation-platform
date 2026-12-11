"use client";

import * as React from "react";
import Link from "next/link";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  Plus,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import type { PostListItem, PostStatus } from "@/lib/client/types";
import { apiFetch, errorMessage } from "@/lib/client/api";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, buttonClasses } from "@/components/ui/button";
import { Badge, PlatformBadge, StatusPill } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatDateTime, relativeTime, truncate } from "@/lib/format";

type ListResponse = {
  items: PostListItem[];
  pagination: { page: number; limit: number; total: number; pages: number };
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const STATUS_DOT: Record<PostStatus, string> = {
  DRAFT: "bg-zinc-400",
  PENDING_APPROVAL: "bg-amber-400",
  APPROVED: "bg-sky-400",
  REJECTED: "bg-rose-400",
  SCHEDULED: "bg-sky-400",
  QUEUED: "bg-violet-400",
  PROCESSING: "bg-fuchsia-400",
  PUBLISHED: "bg-emerald-400",
  FAILED: "bg-rose-400",
  CANCELLED: "bg-zinc-500",
};

export function CalendarView({ role }: { role: string }) {
  const toast = useToast();
  const canWrite = role !== "VIEWER";

  const [month, setMonth] = React.useState(() => startOfMonth(new Date()));
  const [data, setData] = React.useState<ListResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);

  const load = React.useCallback(
    async (options: { background?: boolean } = {}) => {
      if (!options.background) setLoading(true);
      try {
        const result = await apiFetch<ListResponse>(
          "/api/posts?status=SCHEDULED,QUEUED,PROCESSING&sort=scheduled&limit=50",
        );
        setData(result);
      } catch (error) {
        if (!options.background) {
          toast({ title: "Could not load the calendar", description: errorMessage(error), tone: "error" });
        }
      } finally {
        if (!options.background) setLoading(false);
      }
    },
    [toast],
  );

  React.useEffect(() => {
    void load();
  }, [load]);

  React.useEffect(() => {
    const id = window.setInterval(() => void load({ background: true }), 15_000);
    return () => window.clearInterval(id);
  }, [load]);

  const scheduled = (data?.items ?? [])
    .filter((post) => post.scheduledAt)
    .sort((a, b) => new Date(a.scheduledAt!).getTime() - new Date(b.scheduledAt!).getTime());

  const byDay = new Map<string, PostListItem[]>();
  for (const post of scheduled) {
    const key = format(new Date(post.scheduledAt!), "yyyy-MM-dd");
    const bucket = byDay.get(key) ?? [];
    bucket.push(post);
    byDay.set(key, bucket);
  }

  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }),
  });

  const now = Date.now();
  const upcoming = scheduled.filter((post) => new Date(post.scheduledAt!).getTime() >= now).slice(0, 8);
  const monthEvents = scheduled.filter((post) => isSameMonth(new Date(post.scheduledAt!), month));

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={
          <>
            <CalendarDays className="h-3 w-3 text-violet-300" /> Scheduled delivery plan
          </>
        }
        title="Calendar"
        description="Approved, scheduled and in-flight posts plotted by their run time. Every entry is backed by a durable publish job that survives worker restarts."
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => void load()}
              loading={loading || refreshing}
              disabled={refreshing}
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
            {canWrite ? (
              <Link href="/compose" className={buttonClasses("primary", "md")}>
                <Plus className="h-3.5 w-3.5" /> New post
              </Link>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_330px]">
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
            <div>
              <p className="text-sm font-semibold text-ink">{format(month, "MMMM yyyy")}</p>
              <p className="mt-0.5 text-[10px] text-faint">
                {monthEvents.length} scheduled post{monthEvents.length === 1 ? "" : "s"} this month · local time
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="icon"
                onClick={() => setMonth((value) => subMonths(value, 1))}
                aria-label="Previous month"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button variant="outline" size="sm" onClick={() => setMonth(startOfMonth(new Date()))}>
                Today
              </Button>
              <Button
                variant="secondary"
                size="icon"
                onClick={() => setMonth((value) => addMonths(value, 1))}
                aria-label="Next month"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-7 border-b border-line bg-white/[0.015]">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="px-2 py-2 text-center text-[9px] font-semibold uppercase tracking-[0.16em] text-faint"
              >
                {day}
              </div>
            ))}
          </div>

          {loading && !data ? (
            <div className="grid grid-cols-7">
              {Array.from({ length: 35 }).map((_, index) => (
                <div key={index} className="min-h-[104px] border-b border-r border-line/60 p-2">
                  <Skeleton className="h-3 w-5" />
                  <Skeleton className="mt-2 h-8 w-full rounded-md" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-7">
              {days.map((day) => {
                const key = format(day, "yyyy-MM-dd");
                const events = byDay.get(key) ?? [];
                const inMonth = isSameMonth(day, month);
                return (
                  <div
                    key={key}
                    className={cn(
                      "min-h-[104px] border-b border-r border-line/60 p-1.5 sm:min-h-[118px] sm:p-2",
                      !inMonth && "bg-black/20",
                    )}
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <span
                        className={cn(
                          "flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-medium",
                          isToday(day)
                            ? "bg-violet-500 text-white"
                            : inMonth
                              ? "text-muted"
                              : "text-faint/60",
                        )}
                      >
                        {format(day, "d")}
                      </span>
                      {events.length > 3 ? (
                        <span className="text-[8px] text-faint">+{events.length - 3}</span>
                      ) : null}
                    </div>

                    <div className="space-y-1">
                      {events.slice(0, 3).map((post) => (
                        <Link
                          key={post.id}
                          href={`/posts/${post.id}`}
                          className="block rounded-md border border-line bg-white/[0.03] px-1.5 py-1 transition-colors hover:border-violet-400/40 hover:bg-violet-500/10"
                          title={`${post.title} · ${formatDateTime(post.scheduledAt)} · ${post.status}`}
                        >
                          <div className="flex items-center gap-1">
                            <span
                              className={cn("h-1 w-1 shrink-0 rounded-full", STATUS_DOT[post.status])}
                            />
                            <span className="truncate text-[8px] font-medium uppercase tracking-wide text-faint">
                              {format(new Date(post.scheduledAt!), "HH:mm")}
                            </span>
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[9px] leading-tight text-ink">
                            {post.title}
                          </p>
                        </Link>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-2.5 text-[9px] text-faint">
            {(["SCHEDULED", "QUEUED", "PROCESSING"] as PostStatus[]).map((status) => (
              <span key={status} className="inline-flex items-center gap-1.5">
                <span className={cn("h-1.5 w-1.5 rounded-full", STATUS_DOT[status])} />
                {status.charAt(0) + status.slice(1).toLowerCase()}
              </span>
            ))}
            <span className="ml-auto">Click any entry to open the post.</span>
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Up next</CardTitle>
                <p className="mt-1 text-[11px] text-muted">Soonest deliveries from now.</p>
              </div>
              <Badge tone="brand">{upcoming.length}</Badge>
            </CardHeader>
            <CardContent className="space-y-2">
              {upcoming.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line px-3 py-6 text-center">
                  <Clock className="mx-auto h-4 w-4 text-faint" />
                  <p className="mt-2 text-[11px] text-muted">Nothing scheduled yet.</p>
                  {canWrite ? (
                    <Link
                      href="/compose"
                      className="mt-2 inline-flex items-center gap-1 text-[10px] text-violet-300 hover:underline"
                    >
                      <Plus className="h-2.5 w-2.5" /> Generate a post
                    </Link>
                  ) : null}
                </div>
              ) : (
                upcoming.map((post) => (
                  <Link
                    key={post.id}
                    href={`/posts/${post.id}`}
                    className="block rounded-xl border border-line bg-white/[0.015] px-3 py-2.5 transition-colors hover:border-violet-400/35"
                  >
                    <div className="flex items-center gap-2">
                      <Clock className="h-3 w-3 shrink-0 text-violet-300" />
                      <span className="text-[10px] font-medium text-ink">
                        {relativeTime(post.scheduledAt)}
                      </span>
                      <span className="ml-auto">
                        <StatusPill status={post.status} dot={false} />
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-muted">
                      {truncate(post.title, 80)}
                    </p>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      {post.platforms.map((platform) => (
                        <PlatformBadge key={platform} platform={platform} compact />
                      ))}
                      <span className="ml-auto text-[9px] text-faint">{formatDateTime(post.scheduledAt)}</span>
                    </div>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>How scheduling works</CardTitle>
              </div>
              <Info className="h-4 w-4 text-sky-300" />
            </CardHeader>
            <CardContent className="space-y-2.5">
              {[
                {
                  icon: Clock,
                  title: "Delayed, durable jobs",
                  body: "Scheduling writes a PublishJob with a future runAt. The sweeper or worker claims it atomically when due.",
                },
                {
                  icon: RefreshCw,
                  title: "Retries with backoff",
                  body: "Retryable provider errors reschedule the same job with exponential backoff until maxAttempts is exhausted.",
                },
                {
                  icon: ShieldCheck,
                  title: "Approval is checked first",
                  body: "A job is cancelled if the post was edited after approval or is no longer publishable.",
                },
              ].map((item) => (
                <div key={item.title} className="flex gap-2.5">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-line bg-white/[0.03]">
                    <item.icon className="h-3 w-3 text-violet-300" />
                  </span>
                  <div>
                    <p className="text-[11px] font-medium text-ink">{item.title}</p>
                    <p className="mt-0.5 text-[10px] leading-relaxed text-muted">{item.body}</p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
