import { describe, expect, it } from "vitest";
import { idempotencyKeyFor } from "./keys";

describe("idempotencyKeyFor", () => {
  it("is stable for the same post, platform and version", () => {
    const first = idempotencyKeyFor("post_123", "FACEBOOK", 4);
    const second = idempotencyKeyFor("post_123", "FACEBOOK", 4);
    expect(first).toBe("cadence:post_123:FACEBOOK:v4");
    expect(second).toBe(first);
  });

  it("separates platforms", () => {
    expect(idempotencyKeyFor("post_123", "FACEBOOK", 1)).not.toBe(
      idempotencyKeyFor("post_123", "INSTAGRAM", 1),
    );
  });

  it("changes when the content version changes, invalidating stale approvals", () => {
    expect(idempotencyKeyFor("post_123", "INSTAGRAM", 1)).not.toBe(
      idempotencyKeyFor("post_123", "INSTAGRAM", 2),
    );
  });

  it("separates posts", () => {
    expect(idempotencyKeyFor("post_a", "FACEBOOK", 1)).not.toBe(
      idempotencyKeyFor("post_b", "FACEBOOK", 1),
    );
  });
});
