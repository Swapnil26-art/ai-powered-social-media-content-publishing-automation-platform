import { NextRequest } from "next/server";
import { json, withApi } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { ApiError } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";
import { reclaimStaleJobs, runDueJobs } from "@/lib/jobs/service";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Manual reconciliation trigger for the job monitor. Handy on the inline /
 * QStash drivers where there is no long-running worker process: an admin can
 * force due, scheduled and stale jobs to be processed immediately.
 */
export async function POST(req: NextRequest) {
  return withApi(async () => {
    const user = await requireRole("ADMIN");
    const limit = rateLimit(`jobs:sweep:${user.id}`, 6, 60_000);
    if (!limit.ok) {
      throw new ApiError(
        "RATE_LIMITED",
        `The sweeper ran recently. Try again in ${limit.retryAfterSeconds}s.`,
      );
    }

    const reclaimed = await reclaimStaleJobs();
    const outcomes = await runDueJobs(25);
    logger.info("jobs.manual_sweep", {
      actorId: user.id,
      reclaimed,
      processed: outcomes.length,
    });

    return json({
      ok: true,
      reclaimed,
      processed: outcomes.length,
      outcomes,
      at: new Date().toISOString(),
    });
  })(req);
}
