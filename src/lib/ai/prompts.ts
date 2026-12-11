import type { GenerationBrief, GeneratedContent } from "./types";
import type { Finding } from "./compliance";
import { PLATFORM_LIMITS } from "./limits";

const SCHEMA = `{
  "caption": "string — the full post caption, line breaks allowed",
  "hashtags": ["CamelCaseTag", "..."],
  "cta": "one concrete next step",
  "imageIdea": "a short visual direction for the post creative",
  "claims": ["each factual claim made, verbatim"]
}`;

export function buildSystemPrompt(brief: GenerationBrief): string {
  const limits = brief.platforms
    .map((p) => `${PLATFORM_LIMITS[p].label} (max ${PLATFORM_LIMITS[p].captionMax} chars, max ${PLATFORM_LIMITS[p].hashtagsMax} hashtags)`)
    .join(", ");

  return `You are Cadence, a senior social media copywriter working inside a brand-governed publishing platform.

ABSOLUTE RULES
1. Only state facts that appear in the BRAND FACTS or BRIEF sections below. Never invent statistics, percentages, customer counts, awards, prices, certifications, partnerships, timelines or results.
2. Never use guarantee language ("guaranteed", "100%", "risk-free"), medical/financial promises, or superlatives ("best", "#1", "world-class").
3. Do not mention competitors or make comparisons.
4. Respect platform constraints: ${limits}. The caption must fit the strictest selected platform.
5. Produce exactly one caption that reads naturally on every selected platform.
6. Start with a scroll-stopping first line (max 12 words). Use short paragraphs. Plain language. No corporate clichés ("in today's fast-paced world", "unlock", "leverage", "synergy").
7. Hashtags: 3 to 8 values, CamelCase, no "#", no spaces, tightly relevant to the topic. Do not repeat hashtags inside the caption.
8. Emit at most 5 emojis and only when they add meaning.
9. Return STRICT JSON only — no markdown fences, no commentary — matching this schema:
${SCHEMA}`;
}

export function buildUserPrompt(brief: GenerationBrief): string {
  const facts = [
    `Business name: ${brief.businessName}`,
    `What the business does: ${brief.businessDescription}`,
    brief.industry ? `Industry: ${brief.industry}` : null,
    brief.website ? `Website: ${brief.website}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  return `BRAND FACTS (the only permitted source of factual claims)
${facts}

BRIEF
- Topic / goal: ${brief.topic}
- Target audience: ${brief.audience}
- Tone of voice: ${brief.tone}
- Platforms: ${brief.platforms.join(", ")}
- Preferred keywords: ${brief.keywords.length ? brief.keywords.join(", ") : "none supplied"}
- Offer or key message: ${brief.offer ?? "not supplied"}
- Forbidden phrases: ${brief.bannedPhrases.length ? brief.bannedPhrases.join(", ") : "none"}
- Copy variation: ${(brief.variation ?? 0) + 1} (use a different hook than the previous attempt)

Write the post now. Vary the angle (insight, question, myth-busting or behind-the-scenes) based on the copy variation number. Return only the JSON object.`;
}

export function buildRepairPrompt(
  brief: GenerationBrief,
  draft: GeneratedContent,
  findings: Finding[],
): { system: string; user: string } {
  const blocking = findings.filter((f) => f.severity === "block");
  const issues = blocking
    .map((f, i) => `${i + 1}. [${f.rule}] ${f.title}: ${f.detail}${f.match ? ` (found: "${f.match}")` : ""}`)
    .join("\n");

  return {
    system: buildSystemPrompt(brief),
    user: `The draft below failed brand compliance review. Rewrite it so every blocking issue is resolved while keeping the same topic and audience.

BLOCKING ISSUES
${issues}

DRAFT CAPTION
"""
${draft.caption}
"""

DRAFT HASHTAGS: ${draft.hashtags.join(", ")}
DRAFT CTA: ${draft.cta || "none"}

Keep what works, fix what is flagged, and return the full JSON object only.`,
  };
}
