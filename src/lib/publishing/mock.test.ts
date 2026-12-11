import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PublishTarget } from "./types";

const state = vi.hoisted(() => ({
  deliveries: new Map<string, { id: string; externalPostId: string; permalink: string | null }>(),
  findUnique: vi.fn(),
  create: vi.fn(),
}));

vi.mock("../db", () => ({
  prisma: {
    providerDelivery: {
      findUnique: state.findUnique,
      create: state.create,
    },
  },
}));

vi.mock("../env", () => ({
  env: { MOCK_FAILURE_RATE: 0 },
}));

const { MockPublisher } = await import("./mock");

const target: PublishTarget = {
  post: {
    id: "post_1",
    workspaceId: "ws_1",
    caption: "Hello world",
    hashtags: ["Brand"],
    cta: "Book a call",
    mediaUrl: null,
    version: 1,
  },
  platform: "INSTAGRAM",
  idempotencyKey: "cadence:post_1:INSTAGRAM:v1",
  attempt: 1,
  simulateFailures: 0,
};

beforeEach(() => {
  state.deliveries.clear();
  state.findUnique.mockReset();
  state.create.mockReset();
  state.findUnique.mockImplementation(async ({ where }: { where: { idempotencyKey: string } }) => {
    return state.deliveries.get(where.idempotencyKey) ?? null;
  });
  state.create.mockImplementation(
    async ({ data }: { data: Record<string, string> }) => {
      const record = {
        id: `delivery_${state.deliveries.size + 1}`,
        externalPostId: data.externalPostId,
        permalink: data.permalink ?? null,
      };
      state.deliveries.set(data.idempotencyKey, record);
      return record;
    },
  );
});

describe("MockPublisher", () => {
  it("returns a labelled mock permalink and stores a delivery", async () => {
    const publisher = new MockPublisher();
    const result = await publisher.publish(target);

    expect(result.provider).toBe("mock");
    expect(result.externalPostId).toMatch(/^ig_[a-f0-9]{14}$/);
    expect(result.permalink).toContain("instagram.com/mock/p/");
    expect(result.response.simulated).toBe(true);
    expect(state.create).toHaveBeenCalledTimes(1);
  });

  it("replays the same external id for a repeated idempotency key", async () => {
    const publisher = new MockPublisher();
    const first = await publisher.publish(target);
    const second = await publisher.publish(target);

    expect(second.externalPostId).toBe(first.externalPostId);
    expect(second.permalink).toBe(first.permalink);
    expect(second.response.idempotentReplay).toBe(true);
    expect(state.create).toHaveBeenCalledTimes(1);
  });

  it("produces different ids for different platforms and post versions", async () => {
    const publisher = new MockPublisher();
    const facebook = await publisher.publish({
      ...target,
      platform: "FACEBOOK",
      idempotencyKey: "cadence:post_1:FACEBOOK:v1",
    });
    const nextVersion = await publisher.publish({
      ...target,
      idempotencyKey: "cadence:post_1:INSTAGRAM:v2",
    });

    expect(facebook.externalPostId).toMatch(/^fb_/);
    expect(nextVersion.externalPostId).not.toMatch(/^fb_/);
    expect(facebook.externalPostId).not.toBe(nextVersion.externalPostId);
  });

  it("raises a retryable provider error when failures are requested", async () => {
    const publisher = new MockPublisher();
    await expect(
      publisher.publish({ ...target, attempt: 1, simulateFailures: 2 }),
    ).rejects.toMatchObject({
      name: "PublishError",
      retryable: true,
      code: expect.stringMatching(/^provider_/),
    });
  });
});
