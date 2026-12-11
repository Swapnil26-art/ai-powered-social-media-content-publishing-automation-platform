"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Search,
  SlidersHorizontal,
  FileText,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Sparkles,
  ShieldAlert,
} from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/client/api";
import type { PostListItem, PostStatus } from "@/lib/client/types";
import { PageHeader } from "@/components/page-header";
import { Button, buttonClasses } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Card, SectionLabel } from "@/components/ui/card";
import { Badge, PlatformBadge, StatusPill } from "@/components/ui/badge";
import { EmptyState, ScoreRing, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { relativeTime, truncate } from "@/lib/format";

const FILTERS: Array<{ value: string; label: string }> = [
  { value: "", label: "All" },
  { value: "DRAFT", label: "Draft" },
  { value: "PENDING_APPROVAL", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "SCHEDULED", label: "Scheduled" },
  { value: "PUBLISHED", label: "Published" },
  { value: "FAILED", label: "Failed" },
  { value: "REJECTED", label: "Rejected" },
];

type ListResponse = {
  items: PostListItem[];
  pagination: { page: number; limit: number; total: number; pages: number };
};

export function PostsView({ role }: { role: string }) {
  const searchParams = useSearchParams();
  const toast = useToast();
  const canWrite = role !== "VIEWER";

  const [status, setStatus] = React.useState(searchParams.get("status") ?? "");
  const [platform, setPlatform] = React.useState("");
  const [query, setQuery] = React.useState("");
  const [sort, setSort] = React.useState("newest");
  const [page, setPage] = React.useState(1);
  const [data, setData] = React.useState<ListResponse | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    const next = searchParams.get("status");
    if (next !== null) {
      setStatus(next);
      setPage(1);
    }
  }, [searchParams]);

  React.useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (platform) params.set("platform", platform);
      if (query.trim()) params.set("q", query.trim());
      params.set("sort", sort);
      params.set("page", String(page));
      params.set("limit", "10");
      try {
        const result = await apiFetch<ListResponse>(`/api/posts?${params.toString()}`, {
          signal: controller.signal,
        });
        setData(result);
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          toast({ title: "Could not load posts", description: errorMessage(error), tone: "error" });
        }
      } finally {
        setLoading(false);
      }
    }, query ? 300 : 0);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [status, platform, query, sort, page, toast]);

  const total = data?.pagination.total ?? 0;
  const pages = data?.pagination.pages ?? 1;

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={<>Content library</>}
        title="Posts"
        description="Every AI draft, approval decision and delivery in one timeline. Posts can only publish after explicit approval."
        actions={
          canWrite ? (
            <Link href="/compose" className={buttonClasses("primary", "md")}>
              <Sparkles className="h-3.5 w-3.5" />
              Generate post
            </Link>
          ) : (
            <Badge tone="neutral">Read-only account</Badge>
          )
        }
      />

      <Card className="mb-4 p-3">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
              <Input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search captions, titles, topics…"
                className="pl-9"
              />
            </div>
            <Select
              value={platform}
              onChange={(e) => {
                setPlatform(e.target.value);
                setPage(1);
              }}
              className="w-auto min-w-[130px]"
              aria-label="Filter by platform"
            >
              <option value="">All platforms</option>
              <option value="FACEBOOK">Facebook</option>
              <option value="INSTAGRAM">Instagram</option>
            </Select>
            <Select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              className="w-auto min-w-[130px]"
              aria-label="Sort posts"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="scheduled">By schedule</option>
            </Select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <SlidersHorizontal className="mr-1 h-3 w-3 text-faint" />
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
              </button>
            ))}
            <span className="ml-auto text-[10px] text-faint">
              {loading ? "Loading…" : `${total} post${total === 1 ? "" : "s"}`}
            </span>
          </div>
        </div>
      </Card>

      {loading && !data ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-[92px] w-full rounded-2xl" />
          ))}
        </div>
      ) : data && data.items.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-4 w-4" />}
          title="No posts match these filters"
          description="Try clearing the search or generate a new post with the AI composer."
          action={
            canWrite ? (
              <Link href="/compose" className={buttonClasses("secondary", "sm")}>
                <Sparkles className="h-3 w-3" /> Generate content
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="panel overflow-hidden">
          {data?.items.map((post, index) => (
            <Link
              key={post.id}
              href={`/posts/${post.id}`}
              className={cn(
                "group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-white/[0.025] sm:px-5",
                index !== 0 && "border-t border-line/60",
              )}
            >
              <div className="hidden sm:block">
                <ScoreRing score={post.complianceScore} size={44} />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-[13px] font-medium text-ink group-hover:text-violet-200">
                    {post.title}
                  </p>
                  {post.blockingIssues > 0 ? (
                    <Badge tone="danger">
                      <ShieldAlert className="h-2.5 w-2.5" /> {post.blockingIssues} blocker
                      {post.blockingIssues === 1 ? "" : "s"}
                    </Badge>
                  ) : null}
                </div>
                <p className="mt-1 line-clamp-1 max-w-2xl text-[11px] leading-relaxed text-muted">
                  {post.caption}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  {post.platforms.map((p) => (
                    <PlatformBadge key={p} platform={p} />
                  ))}
                  <span className="text-[10px] text-faint">
                    v{post.version} · {post.hashtags.length} hashtags
                  </span>
                  {post.aiDegraded ? (
                    <span className="text-[10px] text-amber-300">offline draft</span>
                  ) : null}
                </div>
              </div>

              <div className="hidden shrink-0 flex-col items-end gap-1.5 lg:flex">
                <StatusPill status={post.status} />
                <span className="text-[10px] text-faint">
                  {post.scheduledAt
                    ? `scheduled ${relativeTime(post.scheduledAt)}`
                    : post.publishedAt
                      ? `published ${relativeTime(post.publishedAt)}`
                      : `updated ${relativeTime(post.updatedAt)}`}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-3">
                <div className="lg:hidden">
                  <StatusPill status={post.status} />
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-violet-300" />
              </div>
            </Link>
          ))}
        </div>
      )}

      {pages > 1 ? (
        <div className="mt-4 flex items-center justify-between">
          <p className="text-[10px] text-faint">
            Page {page} of {pages} · {total} total
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft className="h-3.5 w-3.5" /> Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= pages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
