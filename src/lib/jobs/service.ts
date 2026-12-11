import type { Platform, PublishJob } from "@prisma/client";
import { prisma } from "../db";
import { env } from "../env";
import { logger, errorToLog } from "../logger";
import { ApiError } from "../errors";
import { audit } from "../audit";
import { computeBackoff, getPublisher } from "../publishing";
import { PublishError } from "../publishing/types";
import { enqueueJobs } from "../queue";
import { idempotencyKeyFor } from "./keys";

export { idempotencyKeyFor };

type EnqueueResult = {
  postId: string;
  immediate: boolean;
  jobs: Array<{ id: string; platform: Platform; status: string; runAt: Date }>;
  skipped: number;
};

/**
 * Creates (or re-arms) one publish job per platform. Approval is a hard
 * precondition; the idempotency key is derived from the post version so an
 * edited post can never be published under a stale approval.
 */
export async function enqueuePost(params: {
  postId: string;
  runAt?: Date;
  simulateFailures?: number;
  actorId?: string | null;
}): Promise<EnqueueResult> {
  const runAt = params.runAt && params.runAt.getTime() > Date.now() ? params.runAt : new Date();
  const immediate = runAt.getTime() <= Date.now() + 5_000;

  const result = await prisma.$transaction(async (tx) => {
    const post = await tx.post.findUnique({
      where: { id: params.postId },
      include: { workspace: true },
    });
    if (!post) throw ApiError.notFound("Post not found.");
    if (!post.approvedAt) {
      throw ApiError.conflict(
        "Publishing requires explicit approval. Send this post for review and approve it first.",
        { status: post.status },
      );
    }
    if (!post.platforms.length) throw ApiError.conflict("Select at least one platform first.");
    if (post.status === "PROCESSING") {
      throw ApiError.conflict("This post is already being published. Wait for the current job to finish.");
    }

    const jobStatus = immediate ? "QUEUED" : "SCHEDULED";

    // Supersede any active jobs from an earlier request.
    await tx.publishJob.updateMany({
      where: {
        postId: post.id,
        status: { in: ["QUEUED", "SCHEDULED"] },
      },
      data: {
        status: "CANCELLED",
        finishedAt: new Date(),
        lastError: "Superseded by a newer publish request.",
      },
    });

    const created: Array<{ id: string; platform: Platform; status: string; runAt: Date }> = [];
    let skipped = 0;

    for (const platform of post.platforms) {
      const delivered = await tx.publish.findFirst({
        where: { postId: post.id, platform },
        select: { id: true },
      });
      if (delivered) {
        skipped += 1;
        continue;
      }

      const key = idempotencyKeyFor(post.id, platform, post.version);
      const existing = await tx.publishJob.findUnique({ where: { idempotencyKey: key } });

      const job = existing
        ? await tx.publishJob.update({
            where: { id: existing.id },
            data: {
              status: jobStatus,
              runAt,
              attempts: 0,
              simulateFailures: params.simulateFailures ?? 0,
              postVersion: post.version,
              lastError: null,
              lastErrorCode: null,
              nextRetryAt: null,
              finishedAt: null,
              publishedAt: null,
              externalId: null,
              permalink: null,
              lockedAt: null,
              lockedBy: null,
              startedAt: null,
              queueDriver: env.QUEUE_DRIVER,
            },
          })
        : await tx.publishJob.create({
            data: {
              postId: post.id,
              platform,
              status: jobStatus,
              runAt,
              maxAttempts: env.JOB_MAX_ATTEMPTS,
              simulateFailures: params.simulateFailures ?? 0,
              postVersion: post.version,
              idempotencyKey: key,
              queueDriver: env.QUEUE_DRIVER,
            },
          });

      created.push({ id: job.id, platform, status: job.status, runAt: job.runAt });
    }

    if (created.length) {
      await tx.post.update({
        where: { id: post.id },
        data: {
          status: immediate ? "QUEUED" : "SCHEDULED",
          scheduledAt: runAt,
          rejectedReason: null,
        },
      });
    }

    return { post, created, skipped };
  });

  if (result.created.length) {
    await enqueueJobs(result.created.map((j) => ({ jobId: j.id, runAt: j.runAt })));
  }

  // On the zero-infrastructure driver, deliver immediately in-request so the
  // reviewer sees a published result without waiting for a sweeper tick.
  if (env.QUEUE_DRIVER === "inline" && immediate) {
    await Promise.allSettled(result.created.map((j) => processJob(j.id)));
  }

  await audit({
    workspaceId: result.post.workspaceId,
    actorId: params.actorId,
    action: immediate ? "post.queued" : "post.scheduled",
    entityType: "post",
    entityId: result.post.id,
    metadata: {
      runAt: runAt.toISOString(),
      platforms: result.created.map((j) => j.platform),
      skippedAlreadyPublished: result.skipped,
    },
  });

  return {
    postId: result.post.id,
    immediate,
    jobs: result.created,
    skipped: result.skipped,
  };
}

type ClaimRow = {
  id: string;
  postId: string;
  platform: Platform;
  attempts: number;
  maxAttempts: number;
  simulateFailures: number;
  postVersion: number;
  idempotencyKey: string;
};

/**
 * Atomically claims a due job. The UPDATE ... WHERE status IN (...) RETURNING
 * pattern means only one worker/process can win — no distributed lock needed.
 */
async function claimJob(jobId: string, worker: string): Promise<ClaimRow | null> {
  const rows = await prisma.$queryRaw<ClaimRow[]>`
    UPDATE "PublishJob"
       SET status = 'PROCESSING'::"JobStatus",
           attempts = attempts + 1,
           "lockedAt" = NOW(),
           "lockedBy" = ${worker},
           "startedAt" = COALESCE("startedAt", NOW()),
           "updatedAt" = NOW()
     WHERE id = ${jobId}
       AND status IN ('QUEUED'::"JobStatus", 'SCHEDULED'::"JobStatus")
       AND "runAt" <= NOW()
    RETURNING id, "postId", platform, attempts, "maxAttempts", "simulateFailures", "postVersion", "idempotencyKey"
  `;
  return rows[0] ?? null;
}

export type ProcessOutcome = {
  jobId: string;
  status: "published" | "retry_scheduled" | "failed" | "cancelled" | "skipped";
  attempt?: number;
  nextRunAt?: string;
  error?: string;
  externalPostId?: string;
};

export async function processJob(jobId: string, worker = env.WORKER_NAME): Promise<ProcessOutcome> {
  const log = logger.child({ jobId, worker });
  const claim = await claimJob(jobId, worker);

  if (!claim) {
    return { jobId, status: "skipped" };
  }

  const job = await prisma.publishJob.findUnique({
    where: { id: jobId },
    include: { post: { include: { workspace: true } } },
  });
  if (!job) return { jobId, status: "skipped" };

  const cancel = async (code: string, reason: string): Promise<ProcessOutcome> => {
    await prisma.jobAttempt.create({
      data: {
        jobId,
        attemptNumber: claim.attempts,
        status: "FAILED",
        errorCode: code,
        errorMessage: reason,
        retryable: false,
      },
    });
    await prisma.publishJob.update({
      where: { id: jobId },
      data: { status: "CANCELLED", finishedAt: new Date(), lastError: reason, lockedAt: null },
    });
    await syncPostStatus(job.postId);
    log.warn("job.cancelled", { code, reason });
    return { jobId, status: "cancelled", error: reason };
  };

  if (job.postVersion !== job.post.version) {
    return cancel(
      "approval_revoked",
      "The post was edited after approval, so the approval is no longer valid. Re-approve and publish again.",
    );
  }
  if (!job.post.approvedAt) {
    return cancel("approval_missing", "Publishing requires explicit approval.");
  }
  if (["DRAFT", "PENDING_APPROVAL", "REJECTED", "CANCELLED"].includes(job.post.status)) {
    return cancel(
      "post_not_publishable",
      `The post is in ${job.post.status} state and cannot be published.`,
    );
  }

  const started = Date.now();
  try {
    const publisher = getPublisher();
    const result = await publisher.publish({
      post: {
        id: job.post.id,
        workspaceId: job.post.workspaceId,
        caption: job.post.caption,
        hashtags: job.post.hashtags,
        cta: job.post.cta,
        mediaUrl: job.post.mediaUrl,
        version: job.post.version,
      },
      platform: job.platform,
      idempotencyKey: job.idempotencyKey,
      attempt: claim.attempts,
      simulateFailures: job.simulateFailures,
    });

    await prisma.$transaction([
      prisma.publish.upsert({
        where: { jobId },
        update: {},
        create: {
          postId: job.postId,
          jobId,
          platform: job.platform,
          externalPostId: result.externalPostId,
          permalink: result.permalink,
          idempotencyKey: job.idempotencyKey,
          provider: result.provider,
          publishedAt: new Date(),
        },
      }),
      prisma.publishJob.update({
        where: { id: jobId },
        data: {
          status: "PUBLISHED",
          externalId: result.externalPostId,
          permalink: result.permalink,
          publishedAt: new Date(),
          finishedAt: new Date(),
          lastError: null,
          lastErrorCode: null,
          nextRetryAt: null,
          lockedAt: null,
        },
      }),
      prisma.jobAttempt.create({
        data: {
          jobId,
          attemptNumber: claim.attempts,
          status: "SUCCESS",
          durationMs: Date.now() - started,
          response: {
            externalPostId: result.externalPostId,
            permalink: result.permalink,
            provider: result.provider,
          },
        },
      }),
    ]);

    await syncPostStatus(job.postId);
    await audit({
      workspaceId: job.post.workspaceId,
      action: "job.published",
      entityType: "publish_job",
      entityId: jobId,
      metadata: {
        platform: job.platform,
        externalPostId: result.externalPostId,
        attempt: claim.attempts,
        provider: result.provider,
      },
    });
    log.info("job.published", { platform: job.platform, attempt: claim.attempts });
    return {
      jobId,
      status: "published",
      attempt: claim.attempts,
      externalPostId: result.externalPostId,
    };
  } catch (error) {
    const publishError =
      error instanceof PublishError
        ? error
        : new PublishError("provider_unexpected_error", error instanceof Error ? error.message : String(error), {
            retryable: true,
          });

    const durationMs = Date.now() - started;
    const canRetry = publishError.retryable && claim.attempts < claim.maxAttempts;

    await prisma.jobAttempt.create({
      data: {
        jobId,
        attemptNumber: claim.attempts,
        status: "FAILED",
        errorCode: publishError.code,
        errorMessage: publishError.message.slice(0, 2000),
        retryable: publishError.retryable,
        durationMs,
        response: publishError.response ? (publishError.response as never) : undefined,
      },
    });

    if (canRetry) {
      const delay = computeBackoff(claim.attempts, env.JOB_BACKOFF_BASE_MS, env.JOB_BACKOFF_MAX_MS);
      const nextRunAt = new Date(Date.now() + delay);
      await prisma.publishJob.update({
        where: { id: jobId },
        data: {
          status: "SCHEDULED",
          runAt: nextRunAt,
          nextRetryAt: nextRunAt,
          lastError: publishError.message.slice(0, 1000),
          lastErrorCode: publishError.code,
          lockedAt: null,
        },
      });
      await syncPostStatus(job.postId);
      await enqueueJobs([{ jobId, runAt: nextRunAt }]);
      await audit({
        workspaceId: job.post.workspaceId,
        action: "job.retry_scheduled",
        entityType: "publish_job",
        entityId: jobId,
        metadata: {
          platform: job.platform,
          attempt: claim.attempts,
          maxAttempts: claim.maxAttempts,
          delayMs: delay,
          errorCode: publishError.code,
        },
      });
      log.warn("job.retry_scheduled", { attempt: claim.attempts, delay, code: publishError.code });
      return {
        jobId,
        status: "retry_scheduled",
        attempt: claim.attempts,
        nextRunAt: nextRunAt.toISOString(),
        error: publishError.message,
      };
    }

    await prisma.publishJob.update({
      where: { id: jobId },
      data: {
        status: "FAILED",
        finishedAt: new Date(),
        lastError: publishError.message.slice(0, 1000),
        lastErrorCode: publishError.code,
        nextRetryAt: null,
        lockedAt: null,
      },
    });
    await syncPostStatus(job.postId);
    await audit({
      workspaceId: job.post.workspaceId,
      action: "job.failed",
      entityType: "publish_job",
      entityId: jobId,
      metadata: {
        platform: job.platform,
        attempts: claim.attempts,
        errorCode: publishError.code,
        retryable: publishError.retryable,
      },
    });
    log.error("job.failed_permanently", {
      platform: job.platform,
      attempts: claim.attempts,
      code: publishError.code,
      ...errorToLog(error),
    });

    return {
      jobId,
      status: "failed",
      attempt: claim.attempts,
      error: publishError.message,
    };
  }
}

/** Recomputes the post-level status from its platform jobs. */
export async function syncPostStatus(postId: string): Promise<void> {
  const [post, jobs] = await Promise.all([
    prisma.post.findUnique({ where: { id: postId }, select: { id: true, status: true } }),
    prisma.publishJob.findMany({
      where: { postId },
      select: {
        status: true,
        publishedAt: true,
        runAt: true,
        platform: true,
        idempotencyKey: true,
        postVersion: true,
      },
    }),
  ]);
  if (!post || !jobs.length) return;
  if (["DRAFT", "PENDING_APPROVAL", "REJECTED", "CANCELLED"].includes(post.status)) return;

  let next: typeof post.status | null = null;
  if (jobs.some((j) => j.status === "PROCESSING")) next = "PROCESSING";
  else if (jobs.every((j) => j.status === "PUBLISHED")) next = "PUBLISHED";
  else if (jobs.some((j) => j.status === "QUEUED")) next = "QUEUED";
  else if (jobs.some((j) => j.status === "SCHEDULED")) next = "SCHEDULED";
  else if (jobs.some((j) => j.status === "FAILED")) next = "FAILED";

  if (!next || next === post.status) return;

  const published = jobs.filter((j) => j.status === "PUBLISHED" && j.publishedAt);
  const latestPublished = published.length
    ? new Date(Math.max(...published.map((j) => j.publishedAt!.getTime())))
    : null;
  const nextRun = jobs
    .filter((j) => j.status === "SCHEDULED" || j.status === "QUEUED")
    .map((j) => j.runAt.getTime());

  await prisma.post.update({
    where: { id: postId },
    data: {
      status: next,
      publishedAt: next === "PUBLISHED" ? latestPublished : null,
      scheduledAt: next === "SCHEDULED" && nextRun.length ? new Date(Math.min(...nextRun)) : undefined,
    },
  });
}

/** Finds due jobs and processes them one by one. Safe to call concurrently. */
export async function runDueJobs(limit = 10): Promise<ProcessOutcome[]> {
  const due = await prisma.publishJob.findMany({
    where: {
      status: { in: ["QUEUED", "SCHEDULED"] },
      runAt: { lte: new Date() },
    },
    orderBy: { runAt: "asc" },
    take: limit,
    select: { id: true },
  });

  const outcomes: ProcessOutcome[] = [];
  for (const job of due) {
    outcomes.push(await processJob(job.id));
  }
  return outcomes;
}

/** Worker-crash recovery: PROCESSING rows with an expired lock are re-queued. */
export async function reclaimStaleJobs(staleAfterMinutes = 5): Promise<number> {
  const cutoff = new Date(Date.now() - staleAfterMinutes * 60_000);
  const stale = await prisma.publishJob.findMany({
    where: { status: "PROCESSING", lockedAt: { lt: cutoff } },
    select: { id: true, postId: true, attempts: true },
  });
  for (const job of stale) {
    await prisma.jobAttempt.create({
      data: {
        jobId: job.id,
        attemptNumber: job.attempts,
        status: "FAILED",
        errorCode: "worker_lock_expired",
        errorMessage: `Worker lock expired after ${staleAfterMinutes} minutes; job re-queued by the reconciliation sweeper.`,
        retryable: true,
      },
    });
    await prisma.publishJob.update({
      where: { id: job.id },
      data: {
        status: "QUEUED",
        runAt: new Date(),
        lockedAt: null,
        lastError: "Recovered from an expired worker lock.",
        lastErrorCode: "worker_lock_expired",
      },
    });
    await syncPostStatus(job.postId);
  }
  return stale.length;
}

export async function retryJob(jobId: string, actorId?: string | null): Promise<ProcessOutcome> {
  const job = await prisma.publishJob.findUnique({
    where: { id: jobId },
    include: { post: true },
  });
  if (!job) throw ApiError.notFound("Job not found.");
  if (!["FAILED", "CANCELLED"].includes(job.status)) {
    throw ApiError.conflict(`Only failed or cancelled jobs can be retried (current: ${job.status}).`);
  }
  if (!job.post.approvedAt) {
    throw ApiError.conflict("The post approval is no longer valid. Approve it again before retrying.");
  }
  if (job.post.version !== job.postVersion) {
    throw ApiError.conflict(
      "This job targets an older version of the post. Publish the current version instead.",
    );
  }

  await prisma.publishJob.update({
    where: { id: jobId },
    data: {
      status: "QUEUED",
      runAt: new Date(),
      attempts: 0,
      // A manual retry is a fresh human decision: clear any simulated failure
      // injection so the retry can actually succeed.
      simulateFailures: 0,
      lastError: null,
      lastErrorCode: null,
      nextRetryAt: null,
      finishedAt: null,
      lockedAt: null,
      lockedBy: null,
    },
  });
  await syncPostStatus(job.postId);
  await audit({
    workspaceId: job.post.workspaceId,
    actorId,
    action: "job.retry_requested",
    entityType: "publish_job",
    entityId: jobId,
    metadata: { platform: job.platform, previousStatus: job.status },
  });
  await enqueueJobs([{ jobId, runAt: new Date() }]);
  if (env.QUEUE_DRIVER === "inline") {
    return processJob(jobId);
  }
  return { jobId, status: "skipped" };
}

export async function cancelJobsForPost(postId: string, actorId?: string | null) {
  const result = await prisma.publishJob.updateMany({
    where: { postId, status: { in: ["QUEUED", "SCHEDULED"] } },
    data: {
      status: "CANCELLED",
      finishedAt: new Date(),
      lastError: "Cancelled by a user before delivery.",
    },
  });
  await prisma.post.update({
    where: { id: postId },
    data: { status: "CANCELLED", cancelledAt: new Date() },
  });
  await audit({
    workspaceId: (await prisma.post.findUniqueOrThrow({ where: { id: postId }, select: { workspaceId: true } })).workspaceId,
    actorId,
    action: "post.cancelled",
    entityType: "post",
    entityId: postId,
    metadata: { cancelledJobs: result.count },
  });
  return result.count;
}

export async function publishOverview() {
  const [byStatus, latest] = await Promise.all([
    prisma.publishJob.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.publishJob.findMany({
      orderBy: { updatedAt: "desc" },
      take: 6,
      include: {
        post: { select: { id: true, title: true, status: true } },
      },
    }),
  ]);

  return {
    byStatus: Object.fromEntries(byStatus.map((row) => [row.status, row._count._all])),
    latest: latest.map((job) => ({
      id: job.id,
      platform: job.platform,
      status: job.status,
      attempts: job.attempts,
      lastError: job.lastError,
      runAt: job.runAt,
      updatedAt: job.updatedAt,
      post: job.post,
    })),
  };
}

export type { PublishJob };
