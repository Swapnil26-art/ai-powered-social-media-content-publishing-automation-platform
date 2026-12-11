import { NextRequest } from "next/server";
import { json, searchParams, withApi } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { listPostsQuerySchema } from "@/lib/validation";
import { dashboardStats } from "@/lib/dashboard";
import { runDueJobs } from "@/lib/jobs/service";
import { env } from "@/lib/env";
import { prisma } from "@/lib/db";
import { logger, errorToLog } from "@/lib/logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  return withApi(async (request) => {
    const user = await requireUser();

    // "Lazy scheduler": while someone is looking at the dashboard, the inline
    // driver drains anything that is due. This keeps the free, zero-worker
    // deployment functional; production deployments should use QStash.
    if (env.QUEUE_DRIVER === "inline") {
      const due = await prisma.publishJob.count({
        where: { post: { workspaceId: user.workspaceId }, status: { in: ["QUEUED", "SCHEDULED"] }, runAt: { lte: new Date() } },
      });
      if (due > 0) {
        runDueJobs(Math.min(due, 5)).catch((error) =>
          logger.warn("sweeper.lazy_tick_failed", errorToLog(error)),
        );
      }
    }

    const stats = await dashboardStats(user.workspaceId);
    return json(stats);
  })(req);
}
