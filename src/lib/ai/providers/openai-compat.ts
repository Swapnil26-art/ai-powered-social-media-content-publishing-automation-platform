import { env } from "../../env";
import { AiProviderError } from "../types";
import { ChatJsonEngine } from "./base";
import { postJson, usageFrom } from "./shared";

type ChatResponse = {
  choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  error?: { message?: string };
};

/**
 * Shared implementation for OpenAI-compatible chat completion APIs
 * (Groq and OpenRouter both expose this shape).
 */
export abstract class OpenAiCompatEngine extends ChatJsonEngine {
  protected abstract readonly endpoint: string;
  protected abstract readonly apiKey: string;
  protected abstract readonly extraHeaders: Record<string, string>;

  protected async complete(system: string, user: string) {
    const data = await postJson<ChatResponse>({
      url: this.endpoint,
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        ...this.extraHeaders,
      },
      timeoutMs: env.AI_TIMEOUT_MS,
      label: this.id,
      retries: 1,
      body: {
        model: this.model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        temperature: 0.9,
        max_tokens: 1400,
        response_format: { type: "json_object" },
      },
    });

    if (data.error?.message) throw new AiProviderError(data.error.message, { retryable: true });
    const text = data.choices?.[0]?.message?.content ?? "";
    if (!text.trim()) throw new AiProviderError(`${this.id} returned an empty response.`, { retryable: true });

    return { text, usage: usageFrom(data.usage?.prompt_tokens, data.usage?.completion_tokens) };
  }
}

export class GroqEngine extends OpenAiCompatEngine {
  readonly id = "groq" as const;
  readonly model = env.GROQ_MODEL;
  protected readonly endpoint = "https://api.groq.com/openai/v1/chat/completions";
  protected readonly apiKey = env.GROQ_API_KEY;
  protected readonly extraHeaders = {};
}

export class OpenRouterEngine extends OpenAiCompatEngine {
  readonly id = "openrouter" as const;
  readonly model = env.OPENROUTER_MODEL;
  protected readonly endpoint = "https://openrouter.ai/api/v1/chat/completions";
  protected readonly apiKey = env.OPENROUTER_API_KEY;
  protected readonly extraHeaders = {
    "HTTP-Referer": env.APP_URL,
    "X-Title": "Cadence Social",
  };
}
