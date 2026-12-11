import type { Finding } from "../compliance";
import { normalizeHashtags } from "../compliance";
import type {
  AiEngine,
  GeneratedContent,
  GenerationBrief,
  ProviderContentResult,
} from "../types";

/**
 * Deterministic offline copywriter.
 *
 * It is used when no hosted provider key is configured (or when the provider
 * is unreachable) so the product never dead-ends during a demo. The UI always
 * labels these runs as "offline fallback" — nothing pretends to be a model call.
 */

const CTA: Record<string, string[]> = {
  professional: ["Book a 20-minute intro call to talk it through.", "Request a proposal and we'll reply within one business day."],
  friendly: ["Send us a message — we'd love to hear what you're working on.", "Drop a comment and let's start the conversation."],
  bold: ["Book the call. Bring the messy brief.", "Stop planning. Start shipping — book a slot this week."],
  witty: ["Send us your messiest brief. We'll bring the clarity.", "Comment 'help' and we'll take it from there."],
  luxury: ["Request a private consultation to discuss your project.", "Enquire for availability this season."],
  eco: ["Tell us what you're building — we'll show you the lower-impact way.", "Book a call and we'll map the sustainable option together."],
  playful: ["Drop a 👋 in the comments and we'll take it from there.", "Save this post and send it to the person who needs it."],
  authoritative: ["Book a consultation to review your current setup.", "Read the full breakdown on our site — link in bio."],
};

const TONE_WORDS: Record<string, string> = {
  professional: "considered",
  friendly: "warm",
  bold: "direct",
  witty: "sharp",
  luxury: "quietly confident",
  eco: "low-impact",
  playful: "bright",
  authoritative: "research-led",
};

const HOOKS = [
  (t: string, a: string) => `Most ${a} don't need more content. They need a clearer ${t}.`,
  (t: string, a: string) => `A quick question for ${a}: is your ${t} doing the work you think it is?`,
  (t: string, a: string) => `We hear the same thing from ${a} every week about ${t}.`,
  (t: string, a: string) => `If ${t} is on your list this quarter, start here.`,
  (t: string, a: string) => `The strongest ${t} decisions happen before anything gets designed.`,
];

function topicShort(topic: string): string {
  const clean = topic.replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "");
  const words = clean.split(" ");
  return (words.length > 9 ? words.slice(0, 9).join(" ") : clean).toLowerCase();
}

function camelize(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join("")
    .slice(0, 32);
}

function firstSentence(text: string): string {
  const sentence = text.split(/(?<=[.!?])\s/)[0]?.trim() ?? text.trim();
  return sentence.length > 220 ? `${sentence.slice(0, 217)}…` : sentence;
}

function buildHashtags(brief: GenerationBrief): string[] {
  const banned = new Set(brief.bannedPhrases.map((p) => p.toLowerCase()));
  const seeds = [
    ...brief.keywords,
    ...brief.topic.split(/\s+/).filter((w) => w.length > 3).slice(0, 3),
    brief.industry ?? "",
    "SocialMedia",
    "BrandStory",
    brief.businessName,
  ];

  const tags: string[] = [];
  for (const seed of seeds) {
    const tag = camelize(seed);
    if (!tag || tag.length < 3) continue;
    if (banned.has(tag.toLowerCase())) continue;
    if (tags.some((t) => t.toLowerCase() === tag.toLowerCase())) continue;
    tags.push(tag);
    if (tags.length >= 8) break;
  }
  if (tags.length < 4) {
    for (const filler of ["ContentStrategy", "CreativeProcess", "SmallBusiness", "MarketingTips"]) {
      if (!tags.some((t) => t.toLowerCase() === filler.toLowerCase())) tags.push(filler);
      if (tags.length >= 6) break;
    }
  }
  return normalizeHashtags(tags).tags;
}

export class OfflineEngine implements AiEngine {
  readonly id = "mock" as const;
  readonly model = "cadence-offline-v1";
  readonly offline = true;

  async generate(brief: GenerationBrief): Promise<ProviderContentResult> {
    return {
      content: this.compose(brief, brief.variation ?? 0),
      usage: { promptTokens: 0, outputTokens: 0 },
      raw: "offline-generator",
    };
  }

  async repair(
    brief: GenerationBrief,
    _draft: GeneratedContent,
    _findings: Finding[],
  ): Promise<ProviderContentResult> {
    // Rebuild from the same brand facts with a fresh angle; the deterministic
    // generator never emits claims outside the supplied facts.
    return {
      content: this.compose(brief, (brief.variation ?? 0) + 1),
      usage: { promptTokens: 0, outputTokens: 0 },
      raw: "offline-generator:repair",
    };
  }

  private compose(brief: GenerationBrief, variation: number): GeneratedContent {
    const hook = HOOKS[variation % HOOKS.length];
    const topic = topicShort(brief.topic);
    const audience = brief.audience || "your audience";
    const toneWord = TONE_WORDS[brief.tone] ?? "clear";
    const ctaList = CTA[brief.tone] ?? CTA.professional;
    const cta = ctaList[variation % ctaList.length];

    const keywords = brief.keywords.filter(Boolean).slice(0, 3);
    const benefits = keywords.length
      ? keywords.map((k) => `• ${k.charAt(0).toUpperCase()}${k.slice(1)} that fits how you actually work`)
      : [
          `• A clearer story across every channel`,
          `• Decisions made faster, with fewer revisions`,
          `• A system your team can keep using`,
        ];

    const emoji = ["playful", "friendly", "witty"].includes(brief.tone)
      ? ["✨", "👇", "🌿", "💡"][variation % 4]
      : "";

    const summary = firstSentence(brief.businessDescription);
    const paragraphs = [
      `${hook(topic, audience)} ${emoji}`.trim(),
      `${summary} At ${brief.businessName}, the goal is simple: make ${topic} feel ${toneWord} and genuinely usable for ${audience}.`,
      benefits.join("\n"),
      brief.offer
        ? `This time, we're focused on one thing: ${brief.offer.replace(/[.!?]+$/, "")}.`
        : `No noise, no jargon — just a clear next step for ${audience}.`,
    ];

    const caption = paragraphs.join("\n\n");
    const claim = brief.industry
      ? `${brief.businessName} works in ${brief.industry}.`
      : summary;

    return {
      caption: caption.slice(0, 2_150),
      hashtags: buildHashtags(brief),
      cta,
      imageIdea: `Editorial flat-lay of ${topic} materials on a neutral surface, soft daylight, one accent colour from the ${brief.businessName} palette, generous negative space.`,
      claims: claim ? [claim] : [],
    };
  }
}
