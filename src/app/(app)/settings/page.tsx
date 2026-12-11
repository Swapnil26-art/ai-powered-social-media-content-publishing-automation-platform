import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { aiStatus } from "@/lib/ai";
import { publisherInfo } from "@/lib/publishing";
import { queueInfo } from "@/lib/queue";
import { runtimeConfig } from "@/lib/env";
import { SettingsView } from "./settings-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();

  const [workspace, queue] = await Promise.all([
    prisma.workspace.findUniqueOrThrow({
      where: { id: user.workspaceId },
      include: {
        users: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            avatarColor: true,
            lastLoginAt: true,
            createdAt: true,
          },
          orderBy: { createdAt: "asc" },
        },
      },
    }),
    queueInfo(),
  ]);

  const ai = aiStatus();
  const publisher = publisherInfo();
  const config = runtimeConfig();

  return (
    <SettingsView
      role={user.role}
      currentUserId={user.id}
      demoPassword={process.env.SEED_ADMIN_PASSWORD ?? "Demo1234!"}
      workspace={{
        id: workspace.id,
        name: workspace.name,
        slug: workspace.slug,
        businessName: workspace.businessName,
        businessDescription: workspace.businessDescription,
        industry: workspace.industry,
        website: workspace.website,
        targetAudience: workspace.targetAudience,
        defaultTone: workspace.defaultTone,
        brandKeywords: workspace.brandKeywords,
        bannedPhrases: workspace.bannedPhrases,
        timezone: workspace.timezone,
      }}
      users={workspace.users.map((member) => ({
        ...member,
        lastLoginAt: member.lastLoginAt?.toISOString() ?? null,
        createdAt: member.createdAt.toISOString(),
      }))}
      ai={{
        activeProvider: ai.activeProvider,
        model: ai.model,
        offline: ai.offline,
        requestedProvider: ai.requestedProvider,
        configuredProviders: ai.configuredProviders,
        notice: ai.notice,
      }}
      queue={queue}
      publisher={publisher}
      config={{
        appUrl: config.appUrl,
        workerName: config.workerName,
        jobPolicy: config.jobPolicy,
      }}
    />
  );
}
