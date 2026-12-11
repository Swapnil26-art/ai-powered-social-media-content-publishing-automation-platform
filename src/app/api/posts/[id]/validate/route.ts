import { NextRequest } from "next/server";
import { json, withApi } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { validateStoredPost } from "@/lib/posts/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Re-runs the deterministic compliance engine against the stored post and
 * persists the refreshed report. Used by the detail page's "Re-check" action.
 */
export async function POST(req: NextRequest, ctx: Ctx) {
  return withApi(async () => {
    const user = await requireRole("ADMIN", "MANAGER");
    const { id } = await ctx.params;
    const compliance = await validateStoredPost(user, id);
    return json({ compliance });
  })(req);
}
