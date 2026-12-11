import { NextRequest } from "next/server";
import { json, withApi } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { getJobDetail } from "@/lib/dashboard";
import { ApiError } from "@/lib/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  return withApi(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const job = await getJobDetail(user.workspaceId, id);
    if (!job) throw ApiError.notFound("Job not found.");
    return json({ job });
  })(req);
}
