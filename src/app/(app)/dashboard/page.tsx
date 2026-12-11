import { requireUser } from "@/lib/auth";
import { dashboardStats } from "@/lib/dashboard";
import { DashboardView } from "./dashboard-view";
import type { DashboardData } from "@/lib/client/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requireUser();
  const stats = JSON.parse(JSON.stringify(await dashboardStats(user.workspaceId))) as DashboardData;

  return (
    <DashboardView
      initial={stats}
      user={{ name: user.name, role: user.role, workspace: user.workspace.name }}
    />
  );
}
