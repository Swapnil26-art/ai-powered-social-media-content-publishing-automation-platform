import { NextRequest } from "next/server";
import { json, parseOptionalBody, withApi } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { publishSchema } from "@/lib/validation";
import { scheduleOrPublish } from "@/lib/posts/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, ctx: Ctx) {
  return withApi(async (request) => {
    const user = await requireRole("ADMIN", "MANAGER");
    const { id } = await ctx.params;
    const body = await parseOptionalBody(request, publishSchema);
    const result = await scheduleOrPublish(user, id, {
      scheduledAt: body.scheduledAt,
      simulateFailures: body.simulateFailures,
    });
    return json(result);
  })(req);
}
