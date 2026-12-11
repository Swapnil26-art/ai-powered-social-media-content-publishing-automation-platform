import type { Platform } from "@prisma/client";

/**
 * One delivery key per (post, platform, approved content version).
 *
 * The post version is part of the key on purpose: editing a post bumps its
 * version, so a job created under an older approval can never be replayed as
 * if it belonged to the new content.
 */
export function idempotencyKeyFor(postId: string, platform: Platform, version: number): string {
  return `cadence:${postId}:${platform}:v${version}`;
}
