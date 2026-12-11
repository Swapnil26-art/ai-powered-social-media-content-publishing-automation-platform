import type { Platform } from "@prisma/client";
import type { Finding } from "./compliance";

export type GenerationBrief = {
  businessName: string;
  businessDescription: string;
  industry?: string | null;
  website?: string | null;
  topic: string;
  audience: string;
  tone: string;
  platforms: Platform[];
  keywords: string[];
  bannedPhrases: string[];
  offer?: string | null;
  variation?: number;
};

export type GeneratedContent = {
  caption: string;
  hashtags: string[];
  cta: string;
  imageIdea: string;
  claims: string[];
};

export type Usage = {
  promptTokens: number;
  outputTokens: number;
};

export type ProviderContentResult = {
  content: GeneratedContent;
  usage: Usage;
  raw: string;
};

export interface AiEngine {
  /** Stable id shown in the UI and persisted on every run. */
  readonly id: "gemini" | "groq" | "openrouter" | "mock";
  readonly model: string;
  /** True when no external API is configured and deterministic fallback is used. */
  readonly offline: boolean;
  generate(brief: GenerationBrief): Promise<ProviderContentResult>;
  repair(
    brief: GenerationBrief,
    draft: GeneratedContent,
    findings: Finding[],
  ): Promise<ProviderContentResult>;
}

export class AiProviderError extends Error {
  readonly retryable: boolean;
  readonly status?: number;

  constructor(message: string, options: { retryable?: boolean; status?: number } = {}) {
    super(message);
    this.name = "AiProviderError";
    this.retryable = options.retryable ?? false;
    this.status = options.status;
  }
}
