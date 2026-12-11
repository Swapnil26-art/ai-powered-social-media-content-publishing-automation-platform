import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { JobsView } from "./jobs-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Job monitor" };

export default async function JobsPage() {
  const user = await requireUser();
  return (
    <Suspense fallback={null}>
      <JobsView role={user.role} />
    </Suspense>
  );
}
