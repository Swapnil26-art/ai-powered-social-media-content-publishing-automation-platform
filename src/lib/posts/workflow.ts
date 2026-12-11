import type { PostStatus } from "@prisma/client";
import { ApiError } from "../errors";

/**
 * Post lifecycle state machine.
 *
 * DRAFT -> PENDING_APPROVAL -> APPROVED -> (SCHEDULED|QUEUED) -> PROCESSING
 *   -> PUBLISHED | FAILED        (FAILED -> QUEUED for a manual retry)
 *
 * Publishing is only ever possible from an approved state, and any content
 * edit after approval sends the post back to DRAFT, invalidating the approval.
 */
const TRANSITIONS: Record<PostStatus, PostStatus[]> = {
  DRAFT: ["PENDING_APPROVAL", "CANCELLED"],
  PENDING_APPROVAL: ["APPROVED", "REJECTED", "DRAFT", "CANCELLED"],
  REJECTED: ["DRAFT", "PENDING_APPROVAL", "CANCELLED"],
  APPROVED: ["SCHEDULED", "QUEUED", "CANCELLED"],
  SCHEDULED: ["QUEUED", "CANCELLED", "APPROVED"],
  QUEUED: ["PROCESSING", "SCHEDULED", "CANCELLED"],
  PROCESSING: ["PUBLISHED", "FAILED"],
  FAILED: ["QUEUED", "SCHEDULED", "CANCELLED"],
  PUBLISHED: [],
  CANCELLED: ["DRAFT"],
};

export function canTransition(from: PostStatus, to: PostStatus): boolean {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertTransition(from: PostStatus, to: PostStatus): void {
  if (!canTransition(from, to)) {
    throw ApiError.conflict(
      `Cannot move a post from ${from} to ${to}.`,
      { from, to, allowed: TRANSITIONS[from] },
    );
  }
}

export function allowedNext(from: PostStatus): PostStatus[] {
  return TRANSITIONS[from] ?? [];
}

/** Content edits after approval revoke it. */
export function editResetsApproval(status: PostStatus): boolean {
  return ["PENDING_APPROVAL", "APPROVED", "SCHEDULED", "QUEUED", "REJECTED", "FAILED", "CANCELLED"].includes(
    status,
  );
}

export function isPublishedState(status: PostStatus): boolean {
  return status === "PUBLISHED";
}
