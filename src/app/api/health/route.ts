import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { aiStatus } from "@/lib/ai";
import { json, withApi } from "@/lib/api";
import { queueInfo } from "@/lib/queue";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  return withApi(async () => {
    const started = Date.now();
    let database: "ok" | "error" = "ok";
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      database = "error";
    }
    const queue = await queueInfo();
    const ai = aiStatus();

    return json(
      {
        status: database === "ok" ? "ok" : "degraded",
        database,
        latencyMs: Date.now() - started,
        uptimeSec: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
        environment: env.NODE_ENV,
        queue: queue.driver,
        aiProvider: ai.activeProvider,
        aiOffline: ai.offline,
        publisher: env.PUBLISH_PROVIDER,
        version: "1.0.0",
      },
      { status: database === "ok" ? 200 : 503 },
    );
  }, { internal: true })(req);
}
