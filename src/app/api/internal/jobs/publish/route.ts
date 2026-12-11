import { NextRequest } from "next/server";
import { json, withApi } from "@/lib/api";
import { env } from "@/lib/env";
import { ApiError } from "@/lib/errors";
import { processJob } from "@/lib/jobs/service";
import { logger, errorToLog } from "@/lib/logger";
import { z } from "zod";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const bodySchema = z.object({ jobId: z.string().min(1) });

/**
 * Queue consumer endpoint.
 * Used by Upstash QStash (signature verified) or by any worker that wants an
 * HTTP delivery mechanism (Docker scheduler, cron, manual ops).
 */
export async function POST(req: NextRequest) {
  return withApi(async (request) => {
    const raw = await request.text();

    if (env.QSTASH_CURRENT_SIGNING_KEY) {
      const signature = request.headers.get("upstash-signature");
      if (!signature) throw ApiError.unauthorized("Missing Upstash-Signature header.");
      const { Receiver } = await import("@upstash/qstash");
      const receiver = new Receiver({
        currentSigningKey: env.QSTASH_CURRENT_SIGNING_KEY,
        nextSigningKey: env.QSTASH_NEXT_SIGNING_KEY || undefined,
      });
      const base = (env.QSTASH_CALLBACK_URL || env.APP_URL).replace(/\/$/, "");
      const url = `${base}/api/internal/jobs/publish`;
      const valid = await receiver
        .verify({ signature, body: raw, url })
        .catch((error) => {
          logger.warn("qstash.verify_failed", errorToLog(error));
          return false;
        });
      if (!valid) throw ApiError.unauthorized("Invalid QStash signature.");
    } else {
      const secret =
        request.headers.get("x-cadence-secret") ??
        request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
      if (secret !== env.CRON_SECRET) {
        throw ApiError.unauthorized("Queue consumer requires a valid secret.");
      }
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw ApiError.badRequest("Body must be JSON.");
    }
    const { jobId } = bodySchema.parse(parsed);
    const outcome = await processJob(jobId, "queue-consumer");

    // Always 200 for business outcomes: retries are orchestrated by our own
    // backoff scheduler, not by the HTTP broker.
    return json({ ok: true, outcome });
  }, { internal: true })(req);
}
