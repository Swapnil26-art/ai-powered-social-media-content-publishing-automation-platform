import { describe, expect, it } from "vitest";
import { composeBody, computeBackoff, PublishError } from "./types";

describe("composeBody", () => {
  it("joins caption, CTA and hashtags with readable spacing", () => {
    expect(
      composeBody({
        caption: "A studio note. ",
        cta: "Book a call.",
        hashtags: ["Brand", "Design"],
      }),
    ).toBe("A studio note.\n\nBook a call.\n\n#Brand #Design");
  });

  it("omits empty sections", () => {
    expect(composeBody({ caption: "Hello", cta: "  ", hashtags: [] })).toBe("Hello");
  });
});

describe("computeBackoff", () => {
  it("grows exponentially without jitter", () => {
    expect(computeBackoff(1, 4_000, 300_000, false)).toBe(4_000);
    expect(computeBackoff(2, 4_000, 300_000, false)).toBe(8_000);
    expect(computeBackoff(3, 4_000, 300_000, false)).toBe(16_000);
    expect(computeBackoff(4, 4_000, 300_000, false)).toBe(32_000);
  });

  it("caps the delay at the configured maximum", () => {
    expect(computeBackoff(20, 4_000, 300_000, false)).toBe(300_000);
  });

  it("treats attempt zero as the first attempt", () => {
    expect(computeBackoff(0, 1_000, 60_000, false)).toBe(1_000);
  });

  it("keeps jittered delays inside 75-100% of the capped value", () => {
    for (let i = 0; i < 50; i += 1) {
      const delay = computeBackoff(3, 4_000, 300_000);
      expect(delay).toBeGreaterThanOrEqual(12_000);
      expect(delay).toBeLessThanOrEqual(16_000);
    }
  });
});

describe("PublishError", () => {
  it("carries a machine-readable code, retryability and provider response", () => {
    const error = new PublishError("provider_rate_limited", "429", {
      retryable: true,
      response: { status: 429 },
    });
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("PublishError");
    expect(error.code).toBe("provider_rate_limited");
    expect(error.retryable).toBe(true);
    expect(error.response).toEqual({ status: 429 });
  });

  it("supports permanent failures", () => {
    const error = new PublishError("invalid_media", "Unsupported image", { retryable: false });
    expect(error.retryable).toBe(false);
    expect(error.response).toBeUndefined();
  });
});
