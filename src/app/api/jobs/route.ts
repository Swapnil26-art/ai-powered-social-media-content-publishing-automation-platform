import { NextRequest } from "next/server";
import { json, searchParams, withApi } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { listJobsQuerySchema } from "@/lib/validation";
import { listJobs } from "@/lib/dashboard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  return withApi(async (request) => {
    const user = await requireUser();
    const query = listJobsQuerySchema.parse(Object.fromEntries(searchParams(request)));
    const result = await listJobs(user.workspaceId, query);
    return json(result);
  })(req);
}
