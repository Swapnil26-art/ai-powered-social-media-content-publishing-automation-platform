import { NextRequest } from "next/server";
import { json, withApi } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { retryJob } from "@/lib/jobs/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, ctx: Ctx) {
  return withApi(async () => {
    const user = await requireRole("ADMIN", "MANAGER");
    const { id } = await ctx.params;
    const outcome = await retryJob(id, user.id);
    return json({ outcome });
  })(req);
}
