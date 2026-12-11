import { NextRequest } from "next/server";
import { json, parseBody, withApi } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { updatePostSchema } from "@/lib/validation";
import { deletePost, getPostDetail, updatePost } from "@/lib/posts/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  return withApi(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const detail = await getPostDetail(user.workspaceId, id);
    return json(detail);
  })(req);
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  return withApi(async (request) => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const body = await parseBody(request, updatePostSchema);
    const result = await updatePost(user, id, body);
    return json(result);
  })(req);
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  return withApi(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const result = await deletePost(user, id);
    return json(result);
  })(req);
}
