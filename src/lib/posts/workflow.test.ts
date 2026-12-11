import { describe, expect, it } from "vitest";
import {
  allowedNext,
  assertTransition,
  canTransition,
  editResetsApproval,
  isPublishedState,
} from "./workflow";

describe("post lifecycle state machine", () => {
  it("allows the happy path from draft to published", () => {
    const path = [
      ["DRAFT", "PENDING_APPROVAL"],
      ["PENDING_APPROVAL", "APPROVED"],
      ["APPROVED", "QUEUED"],
      ["QUEUED", "PROCESSING"],
      ["PROCESSING", "PUBLISHED"],
    ] as const;
    for (const [from, to] of path) {
      expect(canTransition(from, to)).toBe(true);
    }
  });

  it("supports scheduled publishing and failure retries", () => {
    expect(canTransition("APPROVED", "SCHEDULED")).toBe(true);
    expect(canTransition("SCHEDULED", "QUEUED")).toBe(true);
    expect(canTransition("PROCESSING", "FAILED")).toBe(true);
    expect(canTransition("FAILED", "QUEUED")).toBe(true);
  });

  it("never allows publishing before approval", () => {
    expect(canTransition("DRAFT", "QUEUED")).toBe(false);
    expect(canTransition("DRAFT", "PROCESSING")).toBe(false);
    expect(canTransition("PENDING_APPROVAL", "QUEUED")).toBe(false);
    expect(canTransition("REJECTED", "QUEUED")).toBe(false);
  });

  it("treats PUBLISHED as terminal", () => {
    expect(allowedNext("PUBLISHED")).toEqual([]);
    expect(canTransition("PUBLISHED", "DRAFT")).toBe(false);
  });

  it("throws a conflict error with allowed transitions on invalid moves", () => {
    expect(() => assertTransition("DRAFT", "PUBLISHED")).toThrowError(/Cannot move a post/);
    try {
      assertTransition("DRAFT", "PUBLISHED");
    } catch (error) {
      const apiError = error as { status: number; details: { allowed: string[] } };
      expect(apiError.status).toBe(409);
      expect(apiError.details.allowed).toContain("PENDING_APPROVAL");
    }
  });

  it("revokes approval when content changes after review", () => {
    expect(editResetsApproval("APPROVED")).toBe(true);
    expect(editResetsApproval("SCHEDULED")).toBe(true);
    expect(editResetsApproval("QUEUED")).toBe(true);
    expect(editResetsApproval("PENDING_APPROVAL")).toBe(true);
    expect(editResetsApproval("DRAFT")).toBe(false);
    expect(editResetsApproval("PUBLISHED")).toBe(false);
  });

  it("identifies the published state", () => {
    expect(isPublishedState("PUBLISHED")).toBe(true);
    expect(isPublishedState("FAILED")).toBe(false);
  });
});
