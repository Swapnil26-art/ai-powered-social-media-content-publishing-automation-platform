import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { logger } from "./logger";

export async function audit(params: {
  workspaceId: string;
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        workspaceId: params.workspaceId,
        actorId: params.actorId ?? null,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        metadata: (params.metadata ?? {}) as Prisma.InputJsonValue,
      },
    });
  } catch (error) {
    logger.warn("audit.write_failed", {
      action: params.action,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
