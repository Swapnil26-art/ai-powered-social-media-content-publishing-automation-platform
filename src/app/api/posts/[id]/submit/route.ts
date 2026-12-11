import { NextRequest } from "next/server";
import { json, parseOptionalBody, withApi } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { submitSchema } from "@/lib/validation";
import { submitPost } from "@/lib/posts/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, ctx: Ctx) {
  return withApi(async (request) => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const body = await parseOptionalBody(request, submitSchema);
    const result = await submitPost(user, id, body.note);
    return json(result);
  })(req);
}
