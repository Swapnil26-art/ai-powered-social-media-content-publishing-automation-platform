import { NextRequest } from "next/server";
import { json, parseOptionalBody, withApi } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { approveSchema } from "@/lib/validation";
import { approvePost } from "@/lib/posts/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, ctx: Ctx) {
  return withApi(async (request) => {
    const user = await requireRole("ADMIN", "MANAGER");
    const { id } = await ctx.params;
    const body = await parseOptionalBody(request, approveSchema);
    const result = await approvePost(user, id, body.comment);
    return json(result);
  })(req);
}
