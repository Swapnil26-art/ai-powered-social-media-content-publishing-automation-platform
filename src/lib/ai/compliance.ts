import type { Platform } from "@prisma/client";
import { PLATFORM_LIMITS } from "./limits";

export type Severity = "block" | "warn" | "info";

export type Finding = {
  id: string;
  rule: string;
  severity: Severity;
  title: string;
  detail: string;
  match?: string;
  suggestion?: string;
  platform?: Platform;
};

export type ComplianceStats = {
  captionLength: number;
  wordCount: number;
  hashtagCount: number;
  emojiCount: number;
  readingTimeSec: number;
};

export type ComplianceReport = {
  score: number;
  blocking: number;
  warnings: number;
  infos: number;
  passed: boolean;
  findings: Finding[];
  stats: ComplianceStats;
  checkedAt: string;
};

export type ContentInput = {
  caption: string;
  hashtags: string[];
  cta?: string | null;
  platforms: Platform[];
  businessDescription?: string | null;
  brandKeywords?: string[];
  bannedPhrases?: string[];
};

type Rule = {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  patterns: RegExp[];
  suggestion: string;
};

/**
 * Unsupported-claim rules.
 *
 * The engine is intentionally deterministic and explainable: reviewers can see
 * exactly which span of copy triggered a finding, and the AI repair step gets
 * the same structured findings. Rules are conservative — "warn" findings never
 * block an approval, only unverifiable/guarantee-style claims do.
 */
const RULES: Rule[] = [
  {
    id: "guarantee",
    severity: "block",
    title: "Absolute guarantee language",
    detail:
      "Guaranteed outcomes cannot be substantiated and breach advertising standards on both Meta platforms.",
    patterns: [
      /\bguarantee(d|s)?\b/gi,
      /\b100\s?%\b/gi,
      /\brisk[\s-]?free\b/gi,
      /\bno[\s-]?risk\b/gi,
      /\binstant(ly)?\s+results?\b/gi,
      /\bovernight\s+success\b/gi,
      /\bnever\s+fails?\b/gi,
      /\balways\s+works?\b/gi,
    ],
    suggestion: "Describe the outcome honestly, e.g. 'designed to help you…' instead of a guarantee.",
  },
  {
    id: "health_financial_claim",
    severity: "block",
    title: "Regulated health or financial claim",
    detail:
      "Health, medical and investment promises are regulated claims and require substantiation plus legal review.",
    patterns: [
      /\b(cure|treat|diagnose|heal)\s+(cancer|disease|illness|anxiety|depression|acne)\b/gi,
      /\b(double|triple)\s+your\s+(income|revenue|money|profits?)\b/gi,
      /\bguaranteed\s+(returns?|profits?|roi)\b/gi,
      /\bget\s+rich\s+(quick|fast)\b/gi,
      /\blose\s+\d+\s?(kg|lbs?|pounds)\s+in\b/gi,
      /\bfda[\s-]approved\b/gi,
    ],
    suggestion: "Remove the regulated claim or replace it with a factual, substantiated statement.",
  },
  {
    id: "unverified_statistic",
    severity: "block",
    title: "Statistic not present in brand facts",
    detail:
      "Numbers, percentages and audience counts must trace back to the business profile. The generator was not given this figure as a fact.",
    patterns: [
      /\b\d{1,3}(?:\.\d+)?\s?%/g,
      /\b\d{2,}(?:,\d{3})*\+?\s+(?:customers|clients|users|businesses|brands|projects|companies|people)\b/gi,
      /\b(?:x|×)\s?\d+(?:\.\d+)?\b/gi,
    ],
    suggestion: "Either remove the figure or add it to the business profile so it is a documented fact.",
  },
  {
    id: "superlative",
    severity: "warn",
    title: "Unsubstantiated superlative",
    detail:
      "Superlatives such as 'best' or '#1' invite competitor challenges unless evidence is supplied.",
    patterns: [
      /\b(best|greatest|leading|top[\s-]rated|world[\s-]class|unbeatable|cheapest|fastest)\b/gi,
      /#\s?1\b/g,
      /\bnumber\s+one\b/gi,
      /\brevolutionary\b/gi,
      /\bgame[\s-]?changer\b/gi,
    ],
    suggestion: "Swap for a specific, provable benefit or add the evidence behind the claim.",
  },
  {
    id: "competitor_disparagement",
    severity: "warn",
    title: "Competitor comparison",
    detail: "Direct comparisons can trigger brand-safety and legal review. Keep comparisons factual.",
    patterns: [/\bbetter\s+than\b/gi, /\bunlike\s+[A-Z][a-z]+\b/g, /\bscam\b/gi, /\brip[\s-]?off\b/gi],
    suggestion: "Focus on your own strengths instead of naming or implying a competitor.",
  },
  {
    id: "placeholder",
    severity: "block",
    title: "Unfinished placeholder text",
    detail: "Template placeholders must be replaced before publishing.",
    patterns: [/\{\{.*?\}\}/g, /\[insert[^\]]*\]/gi, /\blorem ipsum\b/gi, /\bTODO\b/g, /\bXX+\b/g],
    suggestion: "Replace the placeholder with final copy.",
  },
];

const EMOJI = /\p{Extended_Pictographic}/gu;
const CTA_INTENT =
  /\b(comment|shop|learn more|sign up|book|visit|click|download|get started|dm|message|follow|join|try|discover|explore|register|order|claim|save|share|tap|link in bio|reach out|contact)\b/i;

function findAll(text: string, patterns: RegExp[]): string[] {
  const matches = new Set<string>();
  for (const pattern of patterns) {
    const re = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`);
    let m: RegExpExecArray | null;
    let guard = 0;
    while ((m = re.exec(text)) !== null && guard < 10) {
      matches.add(m[0].trim());
      guard += 1;
      if (m.index === re.lastIndex) re.lastIndex += 1;
    }
  }
  return [...matches];
}

function tokenizeNumber(token: string): string {
  return token.replace(/[^\d.]/g, "");
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

/** Strips #, punctuation, duplicates and platform overflow from hashtags. */
export function normalizeHashtags(tags: string[]): { tags: string[]; changed: boolean } {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  let changed = false;
  for (const raw of tags) {
    const base = String(raw ?? "").trim().replace(/^#+/, "");
    const slug = base
      .normalize("NFKC")
      .replace(/[^\p{L}\p{N}_]/gu, "")
      .slice(0, 40);
    if (!slug) {
      changed = true;
      continue;
    }
    const key = slug.toLowerCase();
    if (seen.has(key)) {
      changed = true;
      continue;
    }
    seen.add(key);
    cleaned.push(slug);
    if (slug !== base) changed = true;
  }
  if (cleaned.length > 30) {
    changed = true;
    cleaned.length = 30;
  }
  return { tags: cleaned, changed };
}

export function validateContent(input: ContentInput): ComplianceReport {
  const findings: Finding[] = [];
  const caption = input.caption ?? "";
  const hashtags = input.hashtags ?? [];
  const platforms = input.platforms.length ? input.platforms : (["INSTAGRAM"] as Platform[]);
  const text = `${caption}\n${input.cta ?? ""}\n${hashtags.map((h) => `#${h}`).join(" ")}`;

  const evidence = normalize(
    [input.businessDescription ?? "", ...(input.brandKeywords ?? []), ...(input.bannedPhrases ?? [])].join(" "),
  );

  for (const rule of RULES) {
    for (const match of findAll(text, rule.patterns)) {
      if (rule.id === "unverified_statistic") {
        const numberToken = tokenizeNumber(match);
        const isKnownFact =
          numberToken.length > 0 &&
          new RegExp(`(^|[^\\d.])${numberToken.replace(".", "\\.")}([^\\d]|$)`).test(evidence);
        if (isKnownFact) continue;
      }
      findings.push({
        id: `${rule.id}-${findings.length + 1}`,
        rule: rule.id,
        severity: rule.severity,
        title: rule.title,
        detail: rule.detail,
        match,
        suggestion: rule.suggestion,
      });
    }
  }

  for (const phrase of input.bannedPhrases ?? []) {
    if (!phrase.trim()) continue;
    if (normalize(text).includes(normalize(phrase))) {
      findings.push({
        id: `banned-${findings.length + 1}`,
        rule: "banned_phrase",
        severity: "block",
        title: "Brand-banned phrase detected",
        detail: `"${phrase}" is on this workspace's banned phrase list.`,
        match: phrase,
        suggestion: "Rewrite without the banned phrase.",
      });
    }
  }

  // --- Structure & platform hygiene ---------------------------------------
  const strictest = platforms.reduce(
    (acc, p) => Math.min(acc, PLATFORM_LIMITS[p].captionMax),
    Number.POSITIVE_INFINITY,
  );

  if (caption.trim().length === 0) {
    findings.push({
      id: "caption-empty",
      rule: "caption_empty",
      severity: "block",
      title: "Caption is empty",
      detail: "A post needs a caption before it can be approved.",
      suggestion: "Generate or write a caption.",
    });
  } else if (caption.length > strictest) {
    findings.push({
      id: "caption-too-long",
      rule: "caption_length",
      severity: "block",
      title: "Caption exceeds platform limit",
      detail: `The caption is ${caption.length} characters. The strictest selected platform allows ${strictest}.`,
      suggestion: `Trim the caption below ${strictest} characters.`,
    });
  } else if (caption.trim().length < 40) {
    findings.push({
      id: "caption-short",
      rule: "caption_length",
      severity: "info",
      title: "Very short caption",
      detail: "Short captions are fine, but they often under-explain the offer.",
      suggestion: "Consider adding one concrete benefit or example.",
    });
  }

  for (const platform of platforms) {
    const limits = PLATFORM_LIMITS[platform];
    if (hashtags.length > limits.hashtagsMax) {
      findings.push({
        id: `hashtags-${platform}`,
        rule: "hashtag_limit",
        severity: "block",
        title: `Too many hashtags for ${limits.label}`,
        detail: `${limits.label} allows at most ${limits.hashtagsMax} hashtags; this post has ${hashtags.length}.`,
        platform,
        suggestion: `Remove ${hashtags.length - limits.hashtagsMax} hashtags.`,
      });
    } else if (hashtags.length > limits.recommendedHashtags * 2) {
      findings.push({
        id: `hashtags-many-${platform}`,
        rule: "hashtag_volume",
        severity: "warn",
        title: `Heavy hashtag use for ${limits.label}`,
        detail: `${hashtags.length} hashtags is above the editorial recommendation of ~${limits.recommendedHashtags}.`,
        platform,
        suggestion: "Prioritise 3-8 tightly relevant hashtags.",
      });
    }
  }

  const ctaText = (input.cta ?? "").trim();
  if (!ctaText && !CTA_INTENT.test(caption)) {
    findings.push({
      id: "cta-missing",
      rule: "cta_missing",
      severity: "warn",
      title: "No clear call to action",
      detail: "Posts with a single explicit next step tend to convert better and read as less promotional.",
      suggestion: "Add a CTA such as 'Book a free consultation' or 'Save this for later'.",
    });
  }

  const letters = caption.replace(/[^a-zA-Z]/g, "");
  const upper = caption.replace(/[^A-Z]/g, "");
  if (letters.length > 60 && upper.length / letters.length > 0.4) {
    findings.push({
      id: "shouting",
      rule: "all_caps",
      severity: "warn",
      title: "Excessive capitalisation",
      detail: "More than 40% of the caption is upper-case, which reads as shouting.",
      suggestion: "Use sentence case and reserve capitals for emphasis.",
    });
  }

  const emojiCount = (caption.match(EMOJI) ?? []).length;
  if (emojiCount > 10) {
    findings.push({
      id: "emoji-overload",
      rule: "emoji_density",
      severity: "warn",
      title: "Emoji overload",
      detail: `${emojiCount} emojis were detected. Dense emoji use can reduce accessibility and readability.`,
      suggestion: "Keep emoji use purposeful (up to ~6 per caption).",
    });
  }

  const normalizedTags = normalizeHashtags(hashtags);
  if (normalizedTags.changed) {
    findings.push({
      id: "hashtag-format",
      rule: "hashtag_format",
      severity: "info",
      title: "Hashtags were normalised",
      detail: "Duplicates or unsupported characters were found and cleaned up automatically.",
      suggestion: "Review the saved hashtag list.",
    });
  }

  const blocking = findings.filter((f) => f.severity === "block").length;
  const warnings = findings.filter((f) => f.severity === "warn").length;
  const infos = findings.filter((f) => f.severity === "info").length;
  const score = Math.max(0, Math.min(100, 100 - blocking * 20 - warnings * 6 - infos * 2));
  const words = caption.trim() ? caption.trim().split(/\s+/).length : 0;

  return {
    score,
    blocking,
    warnings,
    infos,
    passed: blocking === 0,
    findings,
    stats: {
      captionLength: caption.length,
      wordCount: words,
      hashtagCount: hashtags.length,
      emojiCount,
      readingTimeSec: Math.max(1, Math.round((words / 200) * 60)),
    },
    checkedAt: new Date().toISOString(),
  };
}
