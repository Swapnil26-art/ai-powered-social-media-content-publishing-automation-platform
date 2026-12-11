import { redirect } from "next/navigation";
import { getSession, publicUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { aiStatus } from "@/lib/ai";
import { AppShell } from "@/components/shell/app-shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSession();
  if (!user) redirect("/login");

  const [pendingApprovals, failedJobs] = await Promise.all([
    prisma.post.count({ where: { workspaceId: user.workspaceId, status: "PENDING_APPROVAL" } }),
    prisma.publishJob.count({
      where: { post: { workspaceId: user.workspaceId }, status: "FAILED" },
    }),
  ]);

  const ai = aiStatus();

  return (
    <AppShell
      user={publicUser(user)}
      ai={{ provider: ai.activeProvider, model: ai.model, offline: ai.offline }}
      counters={{ pendingApprovals, failedJobs }}
    >
      {children}
    </AppShell>
  );
}
