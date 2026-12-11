import type { Platform, Post } from "@prisma/client";

export type PublishTarget = {
  post: Pick<
    Post,
    "id" | "workspaceId" | "caption" | "hashtags" | "cta" | "mediaUrl" | "version"
  >;
  platform: Platform;
  idempotencyKey: string;
  attempt: number;
  simulateFailures: number;
};

export type PublishSuccess = {
  externalPostId: string;
  permalink: string;
  provider: string;
  response: Record<string, unknown>;
};

export class PublishError extends Error {
  readonly code: string;
  readonly retryable: boolean;
  readonly response?: Record<string, unknown>;

  constructor(
    code: string,
    message: string,
    options: { retryable: boolean; response?: Record<string, unknown> },
  ) {
    super(message);
    this.name = "PublishError";
    this.code = code;
    this.retryable = options.retryable;
    this.response = options.response;
  }
}

export interface SocialPublisher {
  readonly id: string;
  publish(target: PublishTarget): Promise<PublishSuccess>;
}

export function composeBody(post: {
  caption: string;
  cta: string | null;
  hashtags: string[];
}): string {
  const parts = [post.caption.trim()];
  if (post.cta?.trim()) parts.push(post.cta.trim());
  if (post.hashtags.length) parts.push(post.hashtags.map((t) => `#${t}`).join(" "));
  return parts.filter(Boolean).join("\n\n");
}

/** Deterministic exponential backoff with optional jitter. */
export function computeBackoff(
  attempt: number,
  baseMs: number,
  maxMs: number,
  jitter = true,
): number {
  const raw = baseMs * 2 ** Math.max(0, attempt - 1);
  const capped = Math.min(raw, maxMs);
  if (!jitter) return Math.round(capped);
  const spread = 0.75 + Math.random() * 0.25;
  return Math.round(Math.min(capped, capped * spread));
}
