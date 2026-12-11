import { NextRequest } from "next/server";
import { json, parseBody, withApi } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { rejectSchema } from "@/lib/validation";
import { rejectPost } from "@/lib/posts/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, ctx: Ctx) {
  return withApi(async (request) => {
    const user = await requireRole("ADMIN", "MANAGER");
    const { id } = await ctx.params;
    const body = await parseBody(request, rejectSchema);
    const result = await rejectPost(user, id, body.reason);
    return json(result);
  })(req);
}
