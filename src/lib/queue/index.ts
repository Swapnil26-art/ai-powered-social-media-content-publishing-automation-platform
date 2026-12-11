import { env } from "../env";
import { logger, errorToLog } from "../logger";

export type EnqueueRequest = { jobId: string; runAt: Date };

export interface QueueDriver {
  readonly id: string;
  enqueue(jobs: EnqueueRequest[]): Promise<void>;
}

/**
 * Inline driver — no external infrastructure.
 * Delayed jobs are picked up by the reconciliation sweeper (instrumentation
 * in local dev, /api/cron/sweeper in production). Immediate jobs are kicked
 * by the job service itself.
 */
class InlineDriver implements QueueDriver {
  readonly id = "inline";
  async enqueue(): Promise<void> {
    /* no-op: the sweeper owns delivery */
  }
}

async function qstashDriver(): Promise<QueueDriver> {
  const { Client } = await import("@upstash/qstash");
  const client = new Client({ token: env.QSTASH_TOKEN });
  const base = (env.QSTASH_CALLBACK_URL || env.APP_URL).replace(/\/$/, "");
  const url = `${base}/api/internal/jobs/publish`;

  return {
    id: "qstash",
    async enqueue(jobs) {
      await Promise.all(
        jobs.map((job) =>
          client.publishJSON({
            url,
            body: { jobId: job.jobId },
            delay: Math.max(0, Math.round((job.runAt.getTime() - Date.now()) / 1000)),
            retries: 2,
            // Dedupe key is scoped to the scheduled time so retries can be
            // re-enqueued after the provider backoff window.
            deduplicationId: `${job.jobId}:${job.runAt.getTime()}`,
            retryDelay: "1000 * 2 ** retried",
            headers: { "x-cadence-driver": "qstash" },
          }),
        ),
      );
    },
  };
}

async function bullmqDriver(): Promise<QueueDriver> {
  const { Queue } = await import("bullmq");
  const IORedis = (await import("ioredis")).default;
  const connection = new IORedis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  });
  const queue = new Queue("cadence-publish", { connection: connection as never });

  return {
    id: "bullmq",
    async enqueue(jobs) {
      await Promise.all(
        jobs.map((job) =>
          queue.add(
            "publish",
            { jobId: job.jobId },
            {
              delay: Math.max(0, job.runAt.getTime() - Date.now()),
              jobId: `${job.jobId}:${job.runAt.getTime()}`,
              removeOnComplete: 200,
              removeOnFail: 500,
              attempts: 1,
            },
          ),
        ),
      );
    },
  };
}

let driverPromise: Promise<QueueDriver> | undefined;

export function getQueueDriver(): Promise<QueueDriver> {
  if (!driverPromise) {
    switch (env.QUEUE_DRIVER) {
      case "qstash":
        driverPromise = qstashDriver().catch((error) => {
          logger.error("queue.qstash_init_failed", errorToLog(error));
          return new InlineDriver();
        });
        break;
      case "bullmq":
        driverPromise = bullmqDriver().catch((error) => {
          logger.error("queue.bullmq_init_failed", errorToLog(error));
          return new InlineDriver();
        });
        break;
      default:
        driverPromise = Promise.resolve(new InlineDriver());
    }
  }
  return driverPromise;
}

/**
 * Enqueue is best-effort: the durable Postgres job row is the source of truth.
 * If the broker is unavailable the sweeper reconciliation loop still delivers
 * every due job, so a broker outage delays publishing but never loses it.
 */
export async function enqueueJobs(jobs: EnqueueRequest[]) {
  if (!jobs.length) return;
  try {
    const driver = await getQueueDriver();
    await driver.enqueue(jobs);
  } catch (error) {
    logger.error("queue.enqueue_failed", { ...errorToLog(error), jobs: jobs.length });
  }
}

export async function queueInfo() {
  const driver = await getQueueDriver();
  return {
    driver: driver.id,
    configured: env.QUEUE_DRIVER,
  };
}
