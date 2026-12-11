import { z } from "zod";
import { normalizeHashtags } from "../compliance";
import { AiProviderError, type GeneratedContent, type Usage } from "../types";

export const generatedContentSchema = z.object({
  caption: z.string().min(1).max(10_000),
  hashtags: z.array(z.string()).max(60).default([]),
  cta: z.string().max(300).default(""),
  imageIdea: z.string().max(1_000).default(""),
  claims: z.array(z.string()).max(30).default([]),
});

export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced?.[1] ?? text).trim();
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new AiProviderError("The model did not return valid JSON.", { retryable: true });
  }
}

export function parseGeneratedContent(text: string): GeneratedContent {
  let parsed: unknown;
  try {
    parsed = extractJson(text);
  } catch (error) {
    throw error instanceof AiProviderError
      ? error
      : new AiProviderError("Could not parse the model response.", { retryable: true });
  }

  const result = generatedContentSchema.safeParse(parsed);
  if (!result.success) {
    throw new AiProviderError("The model response was missing required fields.", { retryable: true });
  }

  const { tags } = normalizeHashtags(result.data.hashtags);
  return {
    caption: result.data.caption.trim().slice(0, 9_000),
    hashtags: tags,
    cta: result.data.cta.trim(),
    imageIdea: result.data.imageIdea.trim(),
    claims: result.data.claims.map((c) => c.trim()).filter(Boolean).slice(0, 20),
  };
}

type FetchOptions = {
  url: string;
  headers?: Record<string, string>;
  body: unknown;
  timeoutMs: number;
  label: string;
  retries?: number;
};

const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);

/**
 * Minimal resilient JSON fetch used by every hosted provider:
 * hard timeout, bounded retries with jitter, and descriptive errors.
 */
export async function postJson<T>(opts: FetchOptions): Promise<T> {
  const attempts = (opts.retries ?? 1) + 1;
  let lastError: unknown;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(opts.url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(opts.headers ?? {}),
        },
        body: JSON.stringify(opts.body),
        signal: AbortSignal.timeout(opts.timeoutMs),
      });

      const text = await response.text();
      if (!response.ok) {
        const retryable = RETRYABLE_STATUS.has(response.status);
        throw new AiProviderError(
          `${opts.label} responded ${response.status}: ${text.slice(0, 300)}`,
          { retryable, status: response.status },
        );
      }
      try {
        return JSON.parse(text) as T;
      } catch {
        throw new AiProviderError(`${opts.label} returned a non-JSON response.`, { retryable: true });
      }
    } catch (error) {
      lastError = error;
      const isAbort = error instanceof DOMException && error.name === "TimeoutError";
      const retryable = isAbort || (error instanceof AiProviderError && error.retryable);
      if (!retryable || attempt === attempts - 1) break;
      await new Promise((r) => setTimeout(r, 600 + Math.random() * 900));
    }
  }

  if (lastError instanceof AiProviderError) throw lastError;
  if (lastError instanceof Error && lastError.name === "TimeoutError") {
    throw new AiProviderError(`${opts.label} timed out.`, { retryable: true });
  }
  throw new AiProviderError(
    `${opts.label} request failed: ${lastError instanceof Error ? lastError.message : String(lastError)}`,
    { retryable: true },
  );
}

export function usageFrom(promptTokens?: number, outputTokens?: number): Usage {
  return {
    promptTokens: Number.isFinite(promptTokens) ? Number(promptTokens) : 0,
    outputTokens: Number.isFinite(outputTokens) ? Number(outputTokens) : 0,
  };
}
