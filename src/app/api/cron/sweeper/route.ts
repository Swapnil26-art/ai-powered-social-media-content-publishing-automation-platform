import { NextRequest } from "next/server";
import { json, withApi } from "@/lib/api";
import { env } from "@/lib/env";
import { ApiError } from "@/lib/errors";
import { reclaimStaleJobs, runDueJobs } from "@/lib/jobs/service";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

function authorized(req: NextRequest) {
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const explicit = req.headers.get("x-cron-secret");
  return bearer === env.CRON_SECRET || explicit === env.CRON_SECRET;
}

/**
 * Reconciliation endpoint. Safe to call from Vercel Cron, GitHub Actions,
 * UptimeRobot, or the BullMQ repeatable job. It reclaims stale locks and
 * delivers every job whose runAt has passed.
 */
async function sweep(req: NextRequest) {
  return withApi(async (request) => {
    if (!authorized(request)) {
      throw ApiError.unauthorized("Invalid cron secret.");
    }
    const reclaimed = await reclaimStaleJobs();
    const outcomes = await runDueJobs(25);
    logger.info("cron.sweeper", { reclaimed, processed: outcomes.length });
    return json({
      ok: true,
      reclaimed,
      processed: outcomes.length,
      outcomes,
      at: new Date().toISOString(),
    });
  }, { internal: true })(req);
}

export const GET = sweep;
export const POST = sweep;
