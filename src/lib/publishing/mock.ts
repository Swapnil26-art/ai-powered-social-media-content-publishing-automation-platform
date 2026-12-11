import crypto from "node:crypto";
import { prisma } from "../db";
import { env } from "../env";
import {
  PublishError,
  type PublishSuccess,
  type PublishTarget,
  type SocialPublisher,
} from "./types";

/**
 * Labelled mock publishing provider.
 *
 * It behaves like a real social API:
 *  - adds network latency,
 *  - enforces an idempotency key (duplicate requests return the same delivery),
 *  - distinguishes retryable (rate limit / timeout) from permanent errors,
 *  - can inject failures on demand so the retry pipeline is demonstrable.
 *
 * Options are not fake data presented as real: every permalink is clearly a
 * mock URL and the UI labels deliveries as simulated.
 */
export class MockPublisher implements SocialPublisher {
  readonly id = "mock";

  async publish(target: PublishTarget): Promise<PublishSuccess> {
    const { platform, idempotencyKey } = target;

    // External idempotency store: a repeated delivery is a no-op.
    const existing = await prisma.providerDelivery.findUnique({
      where: { idempotencyKey },
    });
    if (existing) {
      return {
        externalPostId: existing.externalPostId,
        permalink: existing.permalink ?? "",
        provider: this.id,
        response: { idempotentReplay: true, deliveryId: existing.id },
      };
    }

    await new Promise((r) => setTimeout(r, 250 + Math.random() * 400));

    const configuredRate = Math.min(
      0.95,
      Math.max(0, env.MOCK_FAILURE_RATE),
    );
    const injected = target.attempt <= target.simulateFailures;
    const randomFailure = configuredRate > 0 && Math.random() < configuredRate;

    if (injected || randomFailure) {
      if (Math.random() < 0.85) {
        throw new PublishError(
          "provider_rate_limited",
          `${platform} API returned 429 (rate limit). The delivery will be retried with exponential backoff.`,
          { retryable: true, response: { status: 429, simulated: true } },
        );
      }
      throw new PublishError(
        "provider_transient_error",
        `${platform} API timed out while accepting the post (simulated network error).`,
        { retryable: true, response: { status: 504, simulated: true } },
      );
    }

    const suffix = crypto
      .createHash("sha256")
      .update(idempotencyKey)
      .digest("hex")
      .slice(0, 14);
    const prefix = platform === "FACEBOOK" ? "fb" : "ig";
    const externalPostId = `${prefix}_${suffix}`;
    const permalink =
      platform === "FACEBOOK"
        ? `https://m.facebook.com/mock/posts/${suffix}`
        : `https://www.instagram.com/mock/p/${suffix}`;

    await prisma.providerDelivery.create({
      data: {
        workspaceId: target.post.workspaceId,
        provider: this.id,
        platform,
        idempotencyKey,
        externalPostId,
        permalink,
        payload: {
          caption: target.post.caption,
          simulated: true,
        },
      },
    });

    return {
      externalPostId,
      permalink,
      provider: this.id,
      response: {
        id: externalPostId,
        simulated: true,
        platform,
        latencyProfile: "mock-250-650ms",
      },
    };
  }
}
