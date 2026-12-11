import { NextRequest } from "next/server";
import { json, withApi } from "@/lib/api";
import { publicUser, requireUser } from "@/lib/auth";
import { runtimeConfig } from "@/lib/env";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  return withApi(async () => {
    const user = await requireUser();
    return json({
      user: publicUser(user),
      workspace: {
        ...user.workspace,
        createdAt: user.workspace.createdAt.toISOString(),
        updatedAt: user.workspace.updatedAt.toISOString(),
      },
      config: runtimeConfig(),
    });
  })(req);
}
