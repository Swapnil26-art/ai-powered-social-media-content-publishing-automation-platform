export type ApiFieldErrors = Record<string, string>;

export class ApiClientError extends Error {
  code: string;
  status: number;
  details?: unknown;
  fields?: ApiFieldErrors;

  constructor(message: string, opts: { code?: string; status?: number; details?: unknown; fields?: ApiFieldErrors }) {
    super(message);
    this.name = "ApiClientError";
    this.code = opts.code ?? "INTERNAL";
    this.status = opts.status ?? 500;
    this.details = opts.details;
    this.fields = opts.fields;
  }
}

export async function apiFetch<T>(
  path: string,
  options: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? "GET",
      headers: options.body !== undefined ? { "content-type": "application/json" } : undefined,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiClientError("Network error. Check your connection and try again.", {
      code: "NETWORK",
      status: 0,
    });
  }

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;

  if (!response.ok) {
    const error = data?.error ?? {};
    throw new ApiClientError(error.message ?? `Request failed (${response.status})`, {
      code: error.code,
      status: response.status,
      details: error.details,
      fields: error.details?.fields,
    });
  }
  return data as T;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}
