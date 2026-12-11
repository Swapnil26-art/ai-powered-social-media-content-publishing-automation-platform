/**
 * BullMQ worker entrypoint (docker-compose / self-hosted deployments).
 *
 * Run with: npm run worker
 * Requires REDIS_URL and QUEUE_DRIVER=bullmq.
 */
import "dotenv/config";
import { Queue, Worker } from "bullmq";
import IORedis from "ioredis";
import { processJob, reclaimStaleJobs, runDueJobs } from "./lib/jobs/service";
import { logger } from "./lib/logger";

const connection = new IORedis(process.env.REDIS_URL ?? "redis://localhost:6379", {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
});

const concurrency = Number(process.env.WORKER_CONCURRENCY ?? 4);

const worker = new Worker(
  "cadence-publish",
  async (job) => {
    const jobId = (job.data as { jobId?: string }).jobId;
    if (!jobId) throw new Error("Missing jobId payload");
    return processJob(jobId, process.env.WORKER_NAME ?? "bullmq-worker");
  },
  { connection, concurrency },
);

worker.on("completed", (job) => {
  logger.info("worker.completed", { bullJobId: job.id, data: job.data });
});
worker.on("failed", (job, error) => {
  logger.error("worker.failed", { bullJobId: job?.id, error: error.message });
});
worker.on("error", (error) => {
  logger.error("worker.connection_error", { error: error.message });
});

// Reconciliation loop: picks up delayed jobs whose broker message was lost,
// and reclaims jobs locked by a crashed worker.
const sweeperQueue = new Queue("cadence-sweep", { connection });
await sweeperQueue.add(
  "sweep",
  {},
  {
    repeat: { every: 60_000 },
    jobId: "cadence-reconcile",
    removeOnComplete: true,
  },
);

const sweeper = new Worker(
  "cadence-sweep",
  async () => {
    const reclaimed = await reclaimStaleJobs();
    const outcomes = await runDueJobs(20);
    if (reclaimed || outcomes.length) {
      logger.info("worker.sweep", { reclaimed, processed: outcomes.length });
    }
    return { reclaimed, processed: outcomes.length };
  },
  { connection, concurrency: 1 },
);

logger.info("worker.started", {
  concurrency,
  redis: process.env.REDIS_URL?.replace(/\/\/.*@/, "//***@"),
});

async function shutdown(signal: string) {
  logger.info("worker.shutdown", { signal });
  await worker.close();
  await sweeper.close();
  await sweeperQueue.close();
  await connection.quit();
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
