import { env } from "../../env";
import { AiProviderError } from "../types";
import { ChatJsonEngine } from "./base";
import { postJson, usageFrom } from "./shared";

type GeminiResponse = {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    finishReason?: string;
  }>;
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
};

export class GeminiEngine extends ChatJsonEngine {
  readonly id = "gemini" as const;
  readonly model = env.GEMINI_MODEL;

  protected async complete(system: string, user: string) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      this.model,
    )}:generateContent`;

    const data = await postJson<GeminiResponse>({
      url,
      headers: { "x-goog-api-key": env.GEMINI_API_KEY },
      timeoutMs: env.AI_TIMEOUT_MS,
      label: "Gemini",
      retries: 1,
      body: {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: {
          temperature: 0.9,
          topP: 0.95,
          maxOutputTokens: 1400,
          responseMimeType: "application/json",
          ...(this.model.includes("2.5-flash") ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
        },
      },
    });

    if (data.promptFeedback?.blockReason) {
      throw new AiProviderError(`Gemini blocked the prompt: ${data.promptFeedback.blockReason}`);
    }

    const text =
      data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    if (!text.trim()) {
      throw new AiProviderError("Gemini returned an empty response.", { retryable: true });
    }

    return {
      text,
      usage: usageFrom(
        data.usageMetadata?.promptTokenCount,
        data.usageMetadata?.candidatesTokenCount,
      ),
    };
  }
}
