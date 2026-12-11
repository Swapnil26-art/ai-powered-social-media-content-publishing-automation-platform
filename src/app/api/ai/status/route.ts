import { NextRequest } from "next/server";
import { json, withApi } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { aiStatus } from "@/lib/ai";
import { publisherInfo } from "@/lib/publishing";
import { queueInfo } from "@/lib/queue";
import { runtimeConfig } from "@/lib/env";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  return withApi(async () => {
    const user = await requireUser();
    const [queue, ai, runs] = await Promise.all([
      queueInfo(),
      Promise.resolve(aiStatus()),
      prisma.aiRun.findMany({
        where: { workspaceId: user.workspaceId },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          provider: true,
          model: true,
          status: true,
          latencyMs: true,
          degraded: true,
          createdAt: true,
          findingsCount: true,
        },
      }),
    ]);

    return json({
      ai,
      queue,
      publisher: publisherInfo(),
      config: runtimeConfig(),
      recentRuns: runs,
    });
  })(req);
}
