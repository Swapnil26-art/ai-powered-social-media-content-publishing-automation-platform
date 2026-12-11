import { Prisma, type JobStatus, type Platform } from "@prisma/client";
import { prisma } from "./db";

const DAY = 86_400_000;

export async function dashboardStats(workspaceId: string) {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * DAY);
  const prevWeekStart = new Date(now.getTime() - 14 * DAY);
  const trendStart = new Date(now.getTime() - 13 * DAY);
  trendStart.setUTCHours(0, 0, 0, 0);

  const [
    totalPosts,
    statusGroups,
    jobGroups,
    publishedThisWeek,
    publishedPrevWeek,
    recentPosts,
    recentJobs,
    activity,
    trendRows,
    aiAgg,
    upcoming,
    pendingApprovals,
  ] = await Promise.all([
    prisma.post.count({ where: { workspaceId } }),
    prisma.post.groupBy({
      by: ["status"],
      where: { workspaceId },
      _count: { _all: true },
    }),
    prisma.publishJob.groupBy({
      by: ["status"],
      where: { post: { workspaceId } },
      _count: { _all: true },
    }),
    prisma.publish.count({
      where: { post: { workspaceId }, publishedAt: { gte: weekAgo } },
    }),
    prisma.publish.count({
      where: {
        post: { workspaceId },
        publishedAt: { gte: prevWeekStart, lt: weekAgo },
      },
    }),
    prisma.post.findMany({
      where: { workspaceId },
      orderBy: { updatedAt: "desc" },
      take: 6,
      include: {
        author: { select: { id: true, name: true, avatarColor: true } },
        jobs: {
          select: {
            id: true,
            platform: true,
            status: true,
            runAt: true,
            attempts: true,
            maxAttempts: true,
            lastError: true,
            nextRetryAt: true,
            externalId: true,
            permalink: true,
          },
          orderBy: { createdAt: "asc" },
        },
      },
    }),
    prisma.publishJob.findMany({
      where: { post: { workspaceId } },
      orderBy: { updatedAt: "desc" },
      take: 8,
      include: { post: { select: { id: true, title: true, status: true } } },
    }),
    prisma.auditLog.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: { actor: { select: { id: true, name: true, avatarColor: true } } },
    }),
    prisma.$queryRaw<Array<{ day: string; count: number }>>`
      SELECT to_char(date_trunc('day', p."publishedAt"), 'YYYY-MM-DD') AS day,
             COUNT(*)::int AS count
        FROM "Publish" p
        JOIN "Post" po ON po.id = p."postId"
       WHERE po."workspaceId" = ${workspaceId}
         AND p."publishedAt" >= ${trendStart}
       GROUP BY 1
       ORDER BY 1
    `,
    prisma.aiRun.aggregate({
      where: { workspaceId, createdAt: { gte: new Date(now.getTime() - 30 * DAY) } },
      _count: { _all: true },
      _avg: { latencyMs: true },
      _sum: { promptTokens: true, outputTokens: true },
    }),
    prisma.post.findMany({
      where: { workspaceId, status: "SCHEDULED", scheduledAt: { gte: now } },
      orderBy: { scheduledAt: "asc" },
      take: 4,
      include: { jobs: { select: { platform: true, status: true } } },
    }),
    prisma.post.count({ where: { workspaceId, status: "PENDING_APPROVAL" } }),
  ]);

  const statusCounts = Object.fromEntries(
    statusGroups.map((row) => [row.status, row._count._all]),
  ) as Record<string, number>;
  const jobCounts = Object.fromEntries(
    jobGroups.map((row) => [row.status, row._count._all]),
  ) as Record<string, number>;

  const trendMap = new Map(trendRows.map((r) => [r.day, r.count]));
  const trend = Array.from({ length: 14 }, (_, i) => {
    const date = new Date(trendStart.getTime() + i * DAY);
    const key = date.toISOString().slice(0, 10);
    return { day: key, count: trendMap.get(key) ?? 0 };
  });

  const changePct =
    publishedPrevWeek === 0
      ? publishedThisWeek > 0
        ? 100
        : 0
      : Math.round(((publishedThisWeek - publishedPrevWeek) / publishedPrevWeek) * 100);

  return {
    generatedAt: now.toISOString(),
    totals: {
      posts: totalPosts,
      scheduled: (statusCounts.SCHEDULED ?? 0) + (statusCounts.QUEUED ?? 0),
      published: statusCounts.PUBLISHED ?? 0,
      failedJobs: (jobCounts.FAILED ?? 0),
      drafts: statusCounts.DRAFT ?? 0,
      pendingApproval: pendingApprovals,
      activeJobs: (jobCounts.QUEUED ?? 0) + (jobCounts.SCHEDULED ?? 0) + (jobCounts.PROCESSING ?? 0),
      inFlight: statusCounts.PROCESSING ?? 0,
    },
    weekly: {
      published: publishedThisWeek,
      previous: publishedPrevWeek,
      changePct,
    },
    statusCounts,
    jobCounts,
    trend,
    recentPosts,
    recentJobs,
    activity,
    upcoming,
    ai: {
      runs30d: aiAgg._count._all,
      avgLatencyMs: Math.round(aiAgg._avg.latencyMs ?? 0),
      tokens: (aiAgg._sum.promptTokens ?? 0) + (aiAgg._sum.outputTokens ?? 0),
    },
  };
}

export async function listJobs(
  workspaceId: string,
  query: {
    status?: string;
    platform?: Platform;
    page: number;
    limit: number;
  },
) {
  const statuses = query.status
    ?.split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean) as JobStatus[];

  const where: Prisma.PublishJobWhereInput = {
    post: { workspaceId },
    ...(statuses?.length ? { status: { in: statuses } } : {}),
    ...(query.platform ? { platform: query.platform } : {}),
  };

  const [items, total, counts] = await Promise.all([
    prisma.publishJob.findMany({
      where,
      orderBy: [{ status: "asc" }, { runAt: "desc" }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      include: {
        post: { select: { id: true, title: true, status: true, version: true } },
        attemptsLog: { orderBy: { createdAt: "desc" }, take: 3 },
        publish: { select: { externalPostId: true, permalink: true } },
        _count: { select: { attemptsLog: true } },
      },
    }),
    prisma.publishJob.count({ where }),
    prisma.publishJob.groupBy({
      by: ["status"],
      where: { post: { workspaceId } },
      _count: { _all: true },
    }),
  ]);

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      pages: Math.max(1, Math.ceil(total / query.limit)),
    },
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
  };
}

export async function getJobDetail(workspaceId: string, jobId: string) {
  const job = await prisma.publishJob.findFirst({
    where: { id: jobId, post: { workspaceId } },
    include: {
      post: { select: { id: true, title: true, status: true, version: true, approvedAt: true } },
      attemptsLog: { orderBy: { createdAt: "asc" } },
      publish: true,
    },
  });
  if (!job) return null;
  return job;
}
