import { env } from "../env";
import { MockPublisher } from "./mock";
import { MetaPublisher } from "./meta";
import type { SocialPublisher } from "./types";

let cached: SocialPublisher | undefined;

export function getPublisher(): SocialPublisher {
  if (!cached) {
    cached = env.PUBLISH_PROVIDER === "meta" ? new MetaPublisher() : new MockPublisher();
  }
  return cached;
}

export function publisherInfo() {
  return {
    provider: env.PUBLISH_PROVIDER,
    simulated: env.PUBLISH_PROVIDER === "mock",
    failureRate: env.MOCK_FAILURE_RATE,
  };
}

export { composeBody, computeBackoff, PublishError } from "./types";
export type { PublishTarget, PublishSuccess } from "./types";
