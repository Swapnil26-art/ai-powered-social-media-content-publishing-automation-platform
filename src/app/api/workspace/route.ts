import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { json, withApi } from "@/lib/api";
import { requireRole, requireUser } from "@/lib/auth";
import { workspaceSchema } from "@/lib/validation";
import { parseBody } from "@/lib/api";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  return withApi(async () => {
    const user = await requireUser();
    const workspace = await prisma.workspace.findUniqueOrThrow({
      where: { id: user.workspaceId },
      include: {
        users: {
          select: { id: true, name: true, email: true, role: true, avatarColor: true, lastLoginAt: true },
          orderBy: { createdAt: "asc" },
        },
      },
    });
    return json({ workspace });
  })(req);
}

export async function PATCH(req: NextRequest) {
  return withApi(async (request) => {
    const user = await requireRole("ADMIN");
    const body = await parseBody(request, workspaceSchema);

    const workspace = await prisma.workspace.update({
      where: { id: user.workspaceId },
      data: {
        businessName: body.businessName,
        businessDescription: body.businessDescription,
        industry: body.industry ?? null,
        website: body.website ?? null,
        targetAudience: body.targetAudience ?? null,
        defaultTone: body.defaultTone,
        brandKeywords: body.brandKeywords,
        bannedPhrases: body.bannedPhrases,
        timezone: body.timezone,
      },
    });

    await audit({
      workspaceId: user.workspaceId,
      actorId: user.id,
      action: "workspace.updated",
      entityType: "workspace",
      entityId: workspace.id,
      metadata: { bannedPhrases: body.bannedPhrases.length, keywords: body.brandKeywords.length },
    });

    return json({
      workspace,
      note: "New brand rules apply the next time a post is validated, submitted or approved.",
    });
  })(req);
}
