import { NextRequest } from "next/server";
import { json, withApi } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { seedDemoContent } from "@/lib/demo/dataset";
import { ApiError } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Restores the curated demo dataset (posts, approval trails, jobs, AI runs).
 * Destructive by design but scoped to the caller's workspace and restricted to
 * admins, so a reviewer can always get back to a known-good state.
 */
export async function POST(req: NextRequest) {
  return withApi(async () => {
    const user = await requireRole("ADMIN");
    const limit = rateLimit(`demo:reset:${user.id}`, 3, 600_000);
    if (!limit.ok) {
      throw new ApiError("RATE_LIMITED", "Demo data was reset recently. Try again in a few minutes.");
    }

    const [workspace, users] = await Promise.all([
      prisma.workspace.findUnique({ where: { id: user.workspaceId } }),
      prisma.user.findMany({
        where: { workspaceId: user.workspaceId },
        select: { id: true, role: true, name: true },
      }),
    ]);
    if (!workspace) throw ApiError.notFound("Workspace not found.");

    await seedDemoContent(prisma, workspace, users);
    await audit({
      workspaceId: user.workspaceId,
      actorId: user.id,
      action: "demo.reset",
      entityType: "workspace",
      entityId: workspace.id,
    });

    const [posts, jobs, runs] = await Promise.all([
      prisma.post.count({ where: { workspaceId: workspace.id } }),
      prisma.publishJob.count({ where: { post: { workspaceId: workspace.id } } }),
      prisma.aiRun.count({ where: { workspaceId: workspace.id } }),
    ]);

    return json({
      ok: true,
      message: "Demo dataset restored.",
      counts: { posts, jobs, aiRuns: runs },
    });
  })(req);
}
