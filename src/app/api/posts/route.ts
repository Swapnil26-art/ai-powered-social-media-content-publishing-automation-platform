import { NextRequest } from "next/server";
import { json, parseBody, searchParams, withApi } from "@/lib/api";
import { requireRole, requireUser } from "@/lib/auth";
import { createPostSchema, listPostsQuerySchema } from "@/lib/validation";
import { createPost, listPosts } from "@/lib/posts/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  return withApi(async (request) => {
    const user = await requireUser();
    const query = listPostsQuerySchema.parse(Object.fromEntries(searchParams(request)));
    const result = await listPosts(user.workspaceId, query);
    return json(result);
  })(req);
}

export async function POST(req: NextRequest) {
  return withApi(async (request) => {
    const user = await requireRole("ADMIN", "MANAGER");
    const body = await parseBody(request, createPostSchema);
    const { post, compliance } = await createPost(user, body);
    return json({ post, compliance }, { status: 201 });
  })(req);
}
