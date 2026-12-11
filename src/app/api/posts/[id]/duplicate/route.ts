import { NextRequest } from "next/server";
import { json, withApi } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { duplicatePost } from "@/lib/posts/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, ctx: Ctx) {
  return withApi(async () => {
    const user = await requireRole("ADMIN", "MANAGER");
    const { id } = await ctx.params;
    const post = await duplicatePost(user, id);
    return json({ post }, { status: 201 });
  })(req);
}
