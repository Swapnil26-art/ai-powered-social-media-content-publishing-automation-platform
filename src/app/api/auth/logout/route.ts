import { NextRequest } from "next/server";
import { json, withApi } from "@/lib/api";
import { destroySession, getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  return withApi(async () => {
    const user = await getSession();
    await destroySession();
    return json({ ok: true, signedOut: user?.email ?? null });
  })(req);
}
