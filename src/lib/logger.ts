type Level = "debug" | "info" | "warn" | "error";

const LEVELS: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const threshold = LEVELS[(process.env.LOG_LEVEL as Level) ?? "info"] ?? 20;

const REDACT =
  /(authorization|api[-_]?key|token|secret|password|access[-_]?token)/i;

function scrub(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => scrub(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    out[key] = REDACT.test(key) ? "[redacted]" : scrub(val, depth + 1);
  }
  return out;
}

function write(level: Level, message: string, context?: Record<string, unknown>) {
  if (LEVELS[level] < threshold) return;
  const entry = {
    level,
    time: new Date().toISOString(),
    message,
    ...(context ? (scrub(context) as Record<string, unknown>) : {}),
  };
  const line = JSON.stringify(entry);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export function createLogger(base: Record<string, unknown> = {}) {
  return {
    debug: (msg: string, ctx?: Record<string, unknown>) => write("debug", msg, { ...base, ...ctx }),
    info: (msg: string, ctx?: Record<string, unknown>) => write("info", msg, { ...base, ...ctx }),
    warn: (msg: string, ctx?: Record<string, unknown>) => write("warn", msg, { ...base, ...ctx }),
    error: (msg: string, ctx?: Record<string, unknown>) => write("error", msg, { ...base, ...ctx }),
    child: (extra: Record<string, unknown>) => createLogger({ ...base, ...extra }),
  };
}

export const logger = createLogger({ service: "cadence" });

export function errorToLog(err: unknown) {
  if (err instanceof Error) {
    return { name: err.name, message: err.message, stack: err.stack?.split("\n").slice(0, 8).join("\n") };
  }
  return { error: String(err) };
}
