import { env } from "../env";
import type { AiEngine } from "./types";
import { GeminiEngine } from "./providers/gemini";
import { GroqEngine, OpenRouterEngine } from "./providers/openai-compat";
import { OfflineEngine } from "./providers/mock";

type ProviderId = "gemini" | "groq" | "openrouter" | "mock";

const engines: Partial<Record<ProviderId, AiEngine>> = {};

function hasKey(id: ProviderId): boolean {
  switch (id) {
    case "gemini":
      return Boolean(env.GEMINI_API_KEY);
    case "groq":
      return Boolean(env.GROQ_API_KEY);
    case "openrouter":
      return Boolean(env.OPENROUTER_API_KEY);
    default:
      return true;
  }
}

function instantiate(id: ProviderId): AiEngine {
  if (!engines[id]) {
    switch (id) {
      case "gemini":
        engines[id] = new GeminiEngine();
        break;
      case "groq":
        engines[id] = new GroqEngine();
        break;
      case "openrouter":
        engines[id] = new OpenRouterEngine();
        break;
      default:
        engines[id] = new OfflineEngine();
    }
  }
  return engines[id]!;
}

export function configuredProviders(): ProviderId[] {
  return (["gemini", "groq", "openrouter"] as ProviderId[]).filter(hasKey);
}

/** Resolves the provider to use, falling back to the offline generator. */
export function resolveEngine(): { engine: AiEngine; notice?: string } {
  if (env.AI_PROVIDER !== "auto") {
    if (!hasKey(env.AI_PROVIDER)) {
      return {
        engine: instantiate("mock"),
        notice: `AI_PROVIDER is set to "${env.AI_PROVIDER}" but no API key is configured — using the offline generator.`,
      };
    }
    return { engine: instantiate(env.AI_PROVIDER) };
  }

  const available = configuredProviders();
  if (available.length === 0) {
    return {
      engine: instantiate("mock"),
      notice:
        "No AI provider key is configured. Cadence is running its deterministic offline copywriter; add GEMINI_API_KEY, GROQ_API_KEY or OPENROUTER_API_KEY for live model output.",
    };
  }
  return { engine: instantiate(available[0]) };
}

export function aiStatus() {
  const { engine, notice } = resolveEngine();
  return {
    activeProvider: engine.id,
    model: engine.model,
    offline: engine.offline,
    configuredProviders: configuredProviders(),
    requestedProvider: env.AI_PROVIDER,
    notice,
  };
}

export function offlineEngine(): AiEngine {
  return instantiate("mock");
}
