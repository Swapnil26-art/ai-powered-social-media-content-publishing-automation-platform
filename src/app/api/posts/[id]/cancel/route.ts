import { NextRequest } from "next/server";
import { json, withApi } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { cancelPost } from "@/lib/posts/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, ctx: Ctx) {
  return withApi(async () => {
    const user = await requireRole("ADMIN", "MANAGER");
    const { id } = await ctx.params;
    const detail = await cancelPost(user, id);
    return json(detail);
  })(req);
}
