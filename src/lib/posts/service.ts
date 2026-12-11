import { Prisma, type Platform, type PostStatus } from "@prisma/client";
import { prisma } from "../db";
import { ApiError } from "../errors";
import { audit } from "../audit";
import { normalizeHashtags } from "../ai/compliance";
import { validatePostContent } from "../ai/graph";
import { editResetsApproval } from "./workflow";
import { cancelJobsForPost, enqueuePost } from "../jobs/service";
import type { SessionUser } from "../auth";
import type { CreatePostInput, UpdatePostInput } from "../validation";

const ACTIVE_JOB_STATUSES = ["QUEUED", "SCHEDULED", "PROCESSING"] as const;

const POST_LIST_INCLUDE = {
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
} satisfies Prisma.PostInclude;

function assertCanWrite(user: SessionUser) {
  if (user.role === "VIEWER") {
    throw ApiError.forbidden("Viewers have read-only access. Sign in as an admin or manager.");
  }
}

function assertReviewer(user: SessionUser) {
  if (user.role === "VIEWER") {
    throw ApiError.forbidden("Viewers cannot review or publish content.");
  }
}

export async function listPosts(
  workspaceId: string,
  query: {
    status?: string;
    platform?: Platform;
    q?: string;
    page: number;
    limit: number;
    sort: "newest" | "oldest" | "scheduled";
  },
) {
  const statuses = query.status
    ?.split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean) as PostStatus[];

  const where: Prisma.PostWhereInput = {
    workspaceId,
    ...(statuses?.length ? { status: { in: statuses } } : {}),
    ...(query.platform ? { platforms: { has: query.platform } } : {}),
    ...(query.q
      ? {
          OR: [
            { title: { contains: query.q, mode: "insensitive" } },
            { topic: { contains: query.q, mode: "insensitive" } },
            { caption: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const orderBy: Prisma.PostOrderByWithRelationInput =
    query.sort === "oldest"
      ? { createdAt: "asc" }
      : query.sort === "scheduled"
        ? { scheduledAt: "asc" }
        : { createdAt: "desc" };

  const [items, total] = await Promise.all([
    prisma.post.findMany({
      where,
      include: POST_LIST_INCLUDE,
      orderBy,
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.post.count({ where }),
  ]);

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      pages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getPostDetail(workspaceId: string, postId: string) {
  const post = await prisma.post.findFirst({
    where: { id: postId, workspaceId },
    include: {
      author: { select: { id: true, name: true, email: true, avatarColor: true } },
      approvals: {
        include: { actor: { select: { id: true, name: true, avatarColor: true, role: true } } },
        orderBy: { createdAt: "desc" },
      },
      jobs: {
        include: {
          attemptsLog: { orderBy: { createdAt: "desc" }, take: 25 },
          publish: true,
        },
        orderBy: { createdAt: "asc" },
      },
      publishes: { orderBy: { publishedAt: "desc" } },
    },
  });
  if (!post) throw ApiError.notFound("Post not found.");

  const [aiRun, latestRuns, activity] = await Promise.all([
    post.aiRunId
      ? prisma.aiRun.findUnique({ where: { id: post.aiRunId } })
      : Promise.resolve(null),
    prisma.aiRun.findMany({
      where: { workspaceId, postId },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        provider: true,
        model: true,
        status: true,
        latencyMs: true,
        findingsCount: true,
        degraded: true,
        createdAt: true,
        steps: true,
        promptTokens: true,
        outputTokens: true,
        error: true,
      },
    }),
    prisma.auditLog.findMany({
      where: { workspaceId, entityType: "post", entityId: postId },
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { actor: { select: { id: true, name: true, avatarColor: true } } },
    }),
  ]);

  return { post, aiRun, latestRuns, activity };
}

function complianceData(
  workspace: SessionUser["workspace"],
  input: { caption: string; hashtags: string[]; cta?: string | null; platforms: Platform[] },
) {
  const report = validatePostContent(workspace, {
    caption: input.caption,
    hashtags: input.hashtags,
    cta: input.cta ?? null,
    platforms: input.platforms,
  });
  return { report, json: report as unknown as Prisma.InputJsonValue };
}

export async function createPost(user: SessionUser, input: CreatePostInput) {
  assertCanWrite(user);

  const hashtags = normalizeHashtags(input.hashtags).tags;
  const { report, json } = complianceData(user.workspace, {
    caption: input.caption,
    hashtags,
    cta: input.cta,
    platforms: input.platforms,
  });

  if (input.aiRunId) {
    const run = await prisma.aiRun.findFirst({
      where: { id: input.aiRunId, workspaceId: user.workspaceId },
      select: { id: true },
    });
    if (!run) throw ApiError.badRequest("Unknown AI run reference.");
  }

  const post = await prisma.post.create({
    data: {
      workspaceId: user.workspaceId,
      authorId: user.id,
      title: input.title,
      topic: input.topic,
      audience: input.audience,
      tone: input.tone,
      caption: input.caption,
      hashtags,
      cta: input.cta ?? null,
      imageIdea: input.imageIdea ?? null,
      mediaUrl: input.mediaUrl || null,
      platforms: input.platforms,
      status: "DRAFT",
      compliance: json,
      complianceScore: report.score,
      blockingIssues: report.blocking,
      aiRunId: input.aiRunId ?? null,
      aiProvider: input.aiProvider ?? null,
      aiModel: input.aiModel ?? null,
      aiDegraded: input.aiDegraded,
    },
    include: POST_LIST_INCLUDE,
  });

  await prisma.aiRun
    .updateMany({
      where: { id: input.aiRunId ?? "", workspaceId: user.workspaceId },
      data: { postId: post.id },
    })
    .catch(() => undefined);

  await audit({
    workspaceId: user.workspaceId,
    actorId: user.id,
    action: "post.created",
    entityType: "post",
    entityId: post.id,
    metadata: { status: "DRAFT", platforms: input.platforms, complianceScore: report.score },
  });

  return { post, compliance: report };
}

export async function updatePost(user: SessionUser, postId: string, input: UpdatePostInput) {
  assertCanWrite(user);

  const existing = await prisma.post.findFirst({
    where: { id: postId, workspaceId: user.workspaceId },
    include: { jobs: { select: { id: true, status: true } } },
  });
  if (!existing) throw ApiError.notFound("Post not found.");
  if (existing.status === "PROCESSING") {
    throw ApiError.conflict("A publish job is running. Wait for it to finish before editing.");
  }
  if (existing.status === "PUBLISHED") {
    throw ApiError.conflict("Published posts are immutable. Duplicate the post to create a new version.");
  }

  const contentKeys = ["caption", "hashtags", "cta", "imageIdea", "mediaUrl", "platforms"] as const;
  const contentChanged = contentKeys.some((key) => key in input);

  const nextCaption = input.caption ?? existing.caption;
  const nextHashtags = input.hashtags ? normalizeHashtags(input.hashtags).tags : existing.hashtags;
  const nextCta = input.cta !== undefined ? input.cta : existing.cta;
  const nextPlatforms = input.platforms ?? existing.platforms;

  const { report, json } = complianceData(user.workspace, {
    caption: nextCaption,
    hashtags: nextHashtags,
    cta: nextCta,
    platforms: nextPlatforms,
  });

  const revokeApproval = contentChanged && editResetsApproval(existing.status);
  const hasActiveJobs = existing.jobs.some((j) =>
    ACTIVE_JOB_STATUSES.includes(j.status as (typeof ACTIVE_JOB_STATUSES)[number]),
  );

  const post = await prisma.$transaction(async (tx) => {
    if (revokeApproval && hasActiveJobs) {
      await tx.publishJob.updateMany({
        where: { postId, status: { in: ["QUEUED", "SCHEDULED"] } },
        data: {
          status: "CANCELLED",
          finishedAt: new Date(),
          lastError: "Post edited after approval — job superseded by a new version.",
        },
      });
    }

    const updated = await tx.post.update({
      where: { id: postId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.topic !== undefined ? { topic: input.topic } : {}),
        ...(input.audience !== undefined ? { audience: input.audience } : {}),
        ...(input.tone !== undefined ? { tone: input.tone } : {}),
        ...(input.caption !== undefined ? { caption: input.caption } : {}),
        ...(input.hashtags !== undefined ? { hashtags: nextHashtags } : {}),
        ...(input.cta !== undefined ? { cta: input.cta ?? null } : {}),
        ...(input.imageIdea !== undefined ? { imageIdea: input.imageIdea ?? null } : {}),
        ...(input.mediaUrl !== undefined ? { mediaUrl: input.mediaUrl || null } : {}),
        ...(input.platforms !== undefined ? { platforms: input.platforms } : {}),
        ...(input.aiRunId !== undefined ? { aiRunId: input.aiRunId } : {}),
        ...(input.aiProvider !== undefined ? { aiProvider: input.aiProvider } : {}),
        ...(input.aiModel !== undefined ? { aiModel: input.aiModel } : {}),
        ...(input.aiDegraded !== undefined ? { aiDegraded: input.aiDegraded } : {}),
        compliance: json,
        complianceScore: report.score,
        blockingIssues: report.blocking,
        ...(revokeApproval
          ? {
              status: "DRAFT" as PostStatus,
              approvedAt: null,
              approvedById: null,
              rejectedReason: null,
              scheduledAt: null,
              version: { increment: 1 },
            }
          : {}),
      },
      include: POST_LIST_INCLUDE,
    });

    if (revokeApproval) {
      await tx.approval.create({
        data: {
          postId,
          actorId: user.id,
          action: "REOPENED",
          fromStatus: existing.status,
          toStatus: "DRAFT",
          comment: "Content edited after approval; approval invalidated automatically.",
          snapshot: {
            version: existing.version,
            caption: existing.caption,
          },
        },
      });
    }

    return updated;
  });

  if (input.aiRunId) {
    await prisma.aiRun
      .updateMany({
        where: { id: input.aiRunId, workspaceId: user.workspaceId },
        data: { postId },
      })
      .catch(() => undefined);
  }

  await audit({
    workspaceId: user.workspaceId,
    actorId: user.id,
    action: revokeApproval ? "post.edited_and_approval_revoked" : "post.updated",
    entityType: "post",
    entityId: postId,
    metadata: {
      contentChanged,
      fields: Object.keys(input),
      approvalRevoked: revokeApproval,
      newVersion: post.version,
      complianceScore: report.score,
      blockingIssues: report.blocking,
    },
  });

  return { post, compliance: report, approvalRevoked: revokeApproval };
}

export async function submitPost(user: SessionUser, postId: string, note?: string) {
  assertCanWrite(user);
  const post = await prisma.post.findFirst({
    where: { id: postId, workspaceId: user.workspaceId },
  });
  if (!post) throw ApiError.notFound("Post not found.");
  if (!["DRAFT", "REJECTED"].includes(post.status)) {
    throw ApiError.conflict(`Only drafts or rejected posts can be submitted (current: ${post.status}).`);
  }

  const report = validatePostContent(user.workspace, post);
  if (report.blocking > 0) {
    throw ApiError.validation(
      `Resolve ${report.blocking} blocking compliance issue${report.blocking === 1 ? "" : "s"} before requesting approval.`,
      { findings: report.findings.filter((f) => f.severity === "block") },
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.post.update({
      where: { id: postId },
      data: {
        status: "PENDING_APPROVAL",
        compliance: report as unknown as Prisma.InputJsonValue,
        complianceScore: report.score,
        blockingIssues: report.blocking,
        rejectedReason: null,
      },
      include: POST_LIST_INCLUDE,
    });
    await tx.approval.create({
      data: {
        postId,
        actorId: user.id,
        action: "SUBMITTED",
        fromStatus: post.status,
        toStatus: "PENDING_APPROVAL",
        comment: note ?? null,
        snapshot: {
          version: post.version,
          caption: post.caption,
          hashtags: post.hashtags,
          cta: post.cta,
          complianceScore: report.score,
        },
      },
    });
    return next;
  });

  await audit({
    workspaceId: user.workspaceId,
    actorId: user.id,
    action: "post.submitted",
    entityType: "post",
    entityId: postId,
    metadata: { complianceScore: report.score },
  });

  return { post: updated, compliance: report };
}

export async function approvePost(user: SessionUser, postId: string, comment?: string) {
  assertReviewer(user);
  const post = await prisma.post.findFirst({
    where: { id: postId, workspaceId: user.workspaceId },
  });
  if (!post) throw ApiError.notFound("Post not found.");
  if (post.status !== "PENDING_APPROVAL") {
    throw ApiError.conflict(`Only posts pending approval can be approved (current: ${post.status}).`);
  }

  const report = validatePostContent(user.workspace, post);
  if (report.blocking > 0) {
    throw ApiError.validation(
      "This post contains blocking compliance issues and cannot be approved until they are fixed.",
      { findings: report.findings.filter((f) => f.severity === "block") },
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.post.update({
      where: { id: postId },
      data: {
        status: "APPROVED",
        approvedAt: new Date(),
        approvedById: user.id,
        rejectedReason: null,
        compliance: report as unknown as Prisma.InputJsonValue,
        complianceScore: report.score,
        blockingIssues: 0,
      },
      include: POST_LIST_INCLUDE,
    });
    await tx.approval.create({
      data: {
        postId,
        actorId: user.id,
        action: "APPROVED",
        fromStatus: post.status,
        toStatus: "APPROVED",
        comment: comment ?? null,
        snapshot: {
          version: post.version,
          caption: post.caption,
          hashtags: post.hashtags,
          cta: post.cta,
          complianceScore: report.score,
        },
      },
    });
    return next;
  });

  await audit({
    workspaceId: user.workspaceId,
    actorId: user.id,
    action: "post.approved",
    entityType: "post",
    entityId: postId,
    metadata: { version: post.version, complianceScore: report.score },
  });

  return { post: updated, compliance: report };
}

export async function rejectPost(user: SessionUser, postId: string, reason: string) {
  assertReviewer(user);
  const post = await prisma.post.findFirst({
    where: { id: postId, workspaceId: user.workspaceId },
  });
  if (!post) throw ApiError.notFound("Post not found.");
  if (post.status !== "PENDING_APPROVAL") {
    throw ApiError.conflict(`Only posts pending approval can be rejected (current: ${post.status}).`);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.post.update({
      where: { id: postId },
      data: { status: "REJECTED", rejectedReason: reason, approvedAt: null, approvedById: null },
      include: POST_LIST_INCLUDE,
    });
    await tx.approval.create({
      data: {
        postId,
        actorId: user.id,
        action: "REJECTED",
        fromStatus: post.status,
        toStatus: "REJECTED",
        comment: reason,
        snapshot: { version: post.version },
      },
    });
    return next;
  });

  await audit({
    workspaceId: user.workspaceId,
    actorId: user.id,
    action: "post.rejected",
    entityType: "post",
    entityId: postId,
    metadata: { reason },
  });

  return { post: updated };
}

export async function scheduleOrPublish(
  user: SessionUser,
  postId: string,
  options: { scheduledAt?: Date; simulateFailures?: number },
) {
  assertReviewer(user);
  const post = await prisma.post.findFirst({
    where: { id: postId, workspaceId: user.workspaceId },
    select: { id: true, status: true, approvedAt: true, platforms: true },
  });
  if (!post) throw ApiError.notFound("Post not found.");
  if (post.status === "PUBLISHED") {
    throw ApiError.conflict("This post is already published. Duplicate it to publish a new version.");
  }
  if (post.status === "PROCESSING") {
    throw ApiError.conflict("A publish job is already running for this post.");
  }
  if (!post.approvedAt) {
    throw ApiError.conflict("Publishing is locked until the post is explicitly approved.");
  }

  const result = await enqueuePost({
    postId,
    runAt: options.scheduledAt,
    simulateFailures: options.simulateFailures,
    actorId: user.id,
  });

  const detail = await getPostDetail(user.workspaceId, postId);
  return { ...result, post: detail.post };
}

export async function cancelPost(user: SessionUser, postId: string) {
  assertReviewer(user);
  const post = await prisma.post.findFirst({
    where: { id: postId, workspaceId: user.workspaceId },
  });
  if (!post) throw ApiError.notFound("Post not found.");
  if (!["PENDING_APPROVAL", "APPROVED", "SCHEDULED", "QUEUED", "FAILED"].includes(post.status)) {
    throw ApiError.conflict(`A ${post.status} post cannot be cancelled.`);
  }
  await cancelJobsForPost(postId, user.id);
  return getPostDetail(user.workspaceId, postId);
}

export async function duplicatePost(user: SessionUser, postId: string) {
  assertCanWrite(user);
  const source = await prisma.post.findFirst({
    where: { id: postId, workspaceId: user.workspaceId },
  });
  if (!source) throw ApiError.notFound("Post not found.");

  const { report, json } = complianceData(user.workspace, {
    caption: source.caption,
    hashtags: source.hashtags,
    cta: source.cta,
    platforms: source.platforms,
  });

  const copy = await prisma.post.create({
    data: {
      workspaceId: user.workspaceId,
      authorId: user.id,
      title: `${source.title} (copy)`.slice(0, 140),
      topic: source.topic,
      audience: source.audience,
      tone: source.tone,
      caption: source.caption,
      hashtags: source.hashtags,
      cta: source.cta,
      imageIdea: source.imageIdea,
      mediaUrl: source.mediaUrl,
      platforms: source.platforms,
      status: "DRAFT",
      compliance: json,
      complianceScore: report.score,
      blockingIssues: report.blocking,
    },
    include: POST_LIST_INCLUDE,
  });

  await audit({
    workspaceId: user.workspaceId,
    actorId: user.id,
    action: "post.duplicated",
    entityType: "post",
    entityId: copy.id,
    metadata: { sourcePostId: postId },
  });

  return copy;
}

export async function deletePost(user: SessionUser, postId: string) {
  assertCanWrite(user);
  const post = await prisma.post.findFirst({
    where: { id: postId, workspaceId: user.workspaceId },
    select: { id: true, status: true, title: true },
  });
  if (!post) throw ApiError.notFound("Post not found.");
  if (!["DRAFT", "REJECTED", "CANCELLED", "FAILED"].includes(post.status)) {
    throw ApiError.conflict(
      "Only drafts, rejected, cancelled or failed posts can be deleted. Published history is retained.",
    );
  }
  await prisma.post.delete({ where: { id: postId } });
  await audit({
    workspaceId: user.workspaceId,
    actorId: user.id,
    action: "post.deleted",
    entityType: "post",
    entityId: postId,
    metadata: { title: post.title, status: post.status },
  });
  return { deleted: true };
}

/** Re-runs compliance on demand (used by the editor's "Validate" button). */
export async function validateStoredPost(user: SessionUser, postId: string) {
  const post = await prisma.post.findFirst({
    where: { id: postId, workspaceId: user.workspaceId },
  });
  if (!post) throw ApiError.notFound("Post not found.");
  const report = validatePostContent(user.workspace, post);
  await prisma.post.update({
    where: { id: postId },
    data: {
      compliance: report as unknown as Prisma.InputJsonValue,
      complianceScore: report.score,
      blockingIssues: report.blocking,
    },
  });
  return report;
}
