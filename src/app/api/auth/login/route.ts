import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/errors";
import { json, parseBody, withApi } from "@/lib/api";
import { loginSchema } from "@/lib/validation";
import { createSession, publicUser, type SessionUser } from "@/lib/auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Used to equalise timing when the email does not exist.
let dummyHash: string | undefined;

export async function POST(req: NextRequest) {
  return withApi(async (request) => {
    const ip = clientIp(request.headers);
    const ipLimit = rateLimit(`login:ip:${ip}`, 12, 60_000);
    if (!ipLimit.ok) {
      throw new ApiError("RATE_LIMITED", "Too many login attempts. Try again in a minute.", {
        retryAfterSeconds: ipLimit.retryAfterSeconds,
      });
    }

    const body = await parseBody(request, loginSchema);
    const emailLimit = rateLimit(`login:email:${body.email}`, 6, 60_000);
    if (!emailLimit.ok) {
      throw new ApiError("RATE_LIMITED", "Too many attempts for this account. Try again later.", {
        retryAfterSeconds: emailLimit.retryAfterSeconds,
      });
    }

    const user = await prisma.user.findUnique({
      where: { email: body.email },
      include: { workspace: true },
    });

    if (!user) {
      dummyHash ??= await bcrypt.hash("cadence-timing-equaliser", 10);
      await bcrypt.compare(body.password, dummyHash);
      throw new ApiError("UNAUTHORIZED", "Invalid email or password.");
    }

    const valid = await bcrypt.compare(body.password, user.passwordHash);
    if (!valid) {
      throw new ApiError("UNAUTHORIZED", "Invalid email or password.");
    }

    await createSession(user.id, {
      userAgent: request.headers.get("user-agent"),
      ip,
    });
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await audit({
      workspaceId: user.workspaceId,
      actorId: user.id,
      action: "auth.login",
      entityType: "user",
      entityId: user.id,
      metadata: { ipHashHint: ip.slice(0, 6) },
    });

    return json({ user: publicUser(user as unknown as SessionUser) });
  }, { internal: false })(req);
}
