import { describe, expect, it } from "vitest";
import { normalizeHashtags, validateContent } from "./compliance";

const base = {
  caption:
    "A calm, practical brand sprint for founders who want a clear identity before their next launch.",
  hashtags: ["BrandStrategy", "VisualIdentity", "DesignSprint"],
  cta: "Book a 20-minute intro call.",
  platforms: ["FACEBOOK", "INSTAGRAM"] as const,
  businessDescription:
    "Nordwave Studio is an independent brand and digital design studio in Berlin. We have completed 120 projects.",
  brandKeywords: ["brand strategy", "visual identity"],
  bannedPhrases: ["cheap"],
};

describe("normalizeHashtags", () => {
  it("strips hashes, punctuation and duplicates", () => {
    expect(normalizeHashtags(["#Brand", "brand", "visual identity!", "#", "  "])).toEqual({
      tags: ["Brand", "visualidentity"],
      changed: true,
    });
  });

  it("does not flag already-clean tags", () => {
    expect(normalizeHashtags(["BrandStrategy", "WebDesign"])).toEqual({
      tags: ["BrandStrategy", "WebDesign"],
      changed: false,
    });
  });

  it("caps the list at 30 tags", () => {
    const tags = Array.from({ length: 35 }, (_, i) => `tag${i}`);
    const result = normalizeHashtags(tags);
    expect(result.tags).toHaveLength(30);
    expect(result.changed).toBe(true);
  });
});

describe("validateContent", () => {
  it("passes clean, factual copy", () => {
    const report = validateContent({ ...base, platforms: [...base.platforms] });
    expect(report.passed).toBe(true);
    expect(report.blocking).toBe(0);
    expect(report.stats.captionLength).toBe(base.caption.length);
    expect(report.stats.wordCount).toBeGreaterThan(10);
  });

  it("blocks guarantee language", () => {
    const report = validateContent({
      ...base,
      caption: `${base.caption} We guarantee 100% results.`,
      platforms: [...base.platforms],
    });
    expect(report.passed).toBe(false);
    expect(report.findings.some((f) => f.rule === "guarantee" && f.severity === "block")).toBe(
      true,
    );
  });

  it("blocks regulated health and financial claims", () => {
    const report = validateContent({
      ...base,
      caption: "Our programme will double your revenue and cure anxiety for good.",
      platforms: [...base.platforms],
    });
    const rules = report.findings.map((f) => f.rule);
    expect(rules).toContain("health_financial_claim");
    expect(report.passed).toBe(false);
  });

  it("blocks a statistic that is not in the brand facts", () => {
    const report = validateContent({
      ...base,
      caption: `${base.caption} Trusted by 4,500 clients worldwide.`,
      businessDescription: "A small Berlin design studio.",
      platforms: [...base.platforms],
    });
    expect(report.findings.some((f) => f.rule === "unverified_statistic")).toBe(true);
    expect(report.passed).toBe(false);
  });

  it("accepts a statistic that appears verbatim in the brand facts", () => {
    const report = validateContent({
      ...base,
      caption: `${base.caption} We have completed 120 projects since 2019.`,
      platforms: [...base.platforms],
    });
    expect(report.findings.some((f) => f.rule === "unverified_statistic")).toBe(false);
  });

  it("blocks brand-banned phrases case-insensitively", () => {
    const report = validateContent({
      ...base,
      caption: `${base.caption} Our CHEAP starter package is available.`,
      platforms: [...base.platforms],
    });
    expect(report.findings.some((f) => f.rule === "banned_phrase")).toBe(true);
    expect(report.passed).toBe(false);
  });

  it("blocks unfinished placeholders", () => {
    const report = validateContent({
      ...base,
      caption: `${base.caption} [insert client name] {{date}}`,
      platforms: [...base.platforms],
    });
    expect(report.findings.some((f) => f.rule === "placeholder")).toBe(true);
    expect(report.passed).toBe(false);
  });

  it("warns, but does not block, on superlatives", () => {
    const report = validateContent({
      ...base,
      caption: `${base.caption} We are the best studio for the job.`,
      platforms: [...base.platforms],
    });
    expect(report.findings.some((f) => f.rule === "superlative" && f.severity === "warn")).toBe(
      true,
    );
    expect(report.passed).toBe(true);
  });

  it("applies the strictest caption limit across selected platforms", () => {
    const report = validateContent({
      ...base,
      caption: "a".repeat(2_300),
      platforms: [...base.platforms],
    });
    const finding = report.findings.find((f) => f.rule === "caption_length");
    expect(finding?.severity).toBe("block");
    expect(finding?.detail).toContain("2200");
  });

  it("blocks empty captions", () => {
    const report = validateContent({ ...base, caption: "   ", platforms: [...base.platforms] });
    expect(report.findings.some((f) => f.rule === "caption_empty")).toBe(true);
    expect(report.passed).toBe(false);
  });

  it("warns when there is no call to action", () => {
    const report = validateContent({
      ...base,
      caption: "A quiet studio update about our new Berlin workspace and the team behind it.",
      cta: "",
      platforms: [...base.platforms],
    });
    expect(report.findings.some((f) => f.rule === "cta_missing")).toBe(true);
    expect(report.passed).toBe(true);
  });

  it("scores deterministically from finding severities", () => {
    const report = validateContent({
      ...base,
      caption: `${base.caption} We guarantee results.`,
      platforms: [...base.platforms],
    });
    const expected = Math.max(
      0,
      Math.min(100, 100 - report.blocking * 20 - report.warnings * 6 - report.infos * 2),
    );
    expect(report.score).toBe(expected);
    expect(report.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});
