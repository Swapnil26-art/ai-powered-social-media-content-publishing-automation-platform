import { z } from "zod";

/**
 * Centralised, validated environment configuration.
 * Every optional value has a safe default so the app can boot with an empty
 * .env — it degrades to offline AI + the mock publishing provider.
 */
const schema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  APP_URL: z.string().default("http://localhost:3000"),
  AUTH_SECRET: z.string().min(16, "AUTH_SECRET must be at least 16 characters"),
  CRON_SECRET: z.string().min(8).default("dev-cron-secret"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  AI_PROVIDER: z.enum(["auto", "gemini", "groq", "openrouter", "mock"]).default("auto"),
  GEMINI_API_KEY: z.string().default(""),
  GEMINI_MODEL: z.string().default("gemini-2.5-flash"),
  GROQ_API_KEY: z.string().default(""),
  GROQ_MODEL: z.string().default("llama-3.3-70b-versatile"),
  OPENROUTER_API_KEY: z.string().default(""),
  OPENROUTER_MODEL: z.string().default("meta-llama/llama-3.3-70b-instruct:free"),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(45_000),

  QUEUE_DRIVER: z.enum(["inline", "qstash", "bullmq"]).default("inline"),
  QSTASH_TOKEN: z.string().default(""),
  QSTASH_CURRENT_SIGNING_KEY: z.string().default(""),
  QSTASH_NEXT_SIGNING_KEY: z.string().default(""),
  QSTASH_CALLBACK_URL: z.string().default(""),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  WORKER_NAME: z.string().default("cadence-worker"),

  PUBLISH_PROVIDER: z.enum(["mock", "meta"]).default("mock"),
  MOCK_FAILURE_RATE: z.coerce.number().min(0).max(1).default(0),
  META_GRAPH_VERSION: z.string().default("v23.0"),
  FACEBOOK_PAGE_ID: z.string().default(""),
  FACEBOOK_PAGE_ACCESS_TOKEN: z.string().default(""),
  INSTAGRAM_BUSINESS_ACCOUNT_ID: z.string().default(""),

  JOB_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(4),
  JOB_BACKOFF_BASE_MS: z.coerce.number().int().positive().default(4000),
  JOB_BACKOFF_MAX_MS: z.coerce.number().int().positive().default(300_000),
});

function load() {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return parsed.data;
}

export const env = load();

export const isProd = env.NODE_ENV === "production";

/** Public, non-sensitive view of the AI + queue configuration for the UI. */
export function runtimeConfig() {
  return {
    ai: {
      provider: env.AI_PROVIDER,
      configured: Boolean(
        env.GEMINI_API_KEY || env.GROQ_API_KEY || env.OPENROUTER_API_KEY,
      ),
      model:
        env.AI_PROVIDER === "gemini"
          ? env.GEMINI_MODEL
          : env.AI_PROVIDER === "groq"
            ? env.GROQ_MODEL
            : env.AI_PROVIDER === "openrouter"
              ? env.OPENROUTER_MODEL
              : "offline-generator",
    },
    queueDriver: env.QUEUE_DRIVER,
    publisher: env.PUBLISH_PROVIDER,
    mockFailureRate: env.MOCK_FAILURE_RATE,
    workerName: env.WORKER_NAME,
    appUrl: env.APP_URL,
    jobPolicy: {
      maxAttempts: env.JOB_MAX_ATTEMPTS,
      backoffBaseMs: env.JOB_BACKOFF_BASE_MS,
      backoffMaxMs: env.JOB_BACKOFF_MAX_MS,
    },
  };
}
