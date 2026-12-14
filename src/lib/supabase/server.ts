export const SUPABASE_TIMEOUT_MS = 12_000;

export type SupabaseErrorKind =
  | "not_configured"
  | "timeout"
  | "network"
  | "http";

export interface SupabaseConfig {
  url: string;
  serviceRoleKey: string;
}

export interface SupabaseCallOptions {
  config?: SupabaseConfig;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

export function getSupabaseConfig(override?: SupabaseConfig): SupabaseConfig | null {
  if (override) {
    return override.url && override.serviceRoleKey ? override : null;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceRoleKey) {
    return null;
  }

  return {
    url: url.replace(/\/+$/, ""),
    serviceRoleKey,
  };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

export async function callSupabaseRest<T>(
  path: string,
  init: RequestInit = {},
  options: SupabaseCallOptions = {}
): Promise<
  { ok: true; data: T } | { ok: false; status: number; errorKind: SupabaseErrorKind }
> {
  const config = getSupabaseConfig(options.config);
  if (!config) {
    return { ok: false, status: 503, errorKind: "not_configured" };
  }

  const fetchFn = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? SUPABASE_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchFn(`${config.url}/rest/v1/${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        apikey: config.serviceRoleKey,
        Authorization: `Bearer ${config.serviceRoleKey}`,
        ...(init.headers ?? {}),
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      return { ok: false, status: response.status, errorKind: "http" };
    }

    if (response.status === 204) {
      return { ok: true, data: null as T };
    }

    const data = (await response.json().catch(() => null)) as T;
    return { ok: true, data };
  } catch (error) {
    const isAbort =
      error instanceof Error &&
      (error.name === "AbortError" || error.name === "TimeoutError");
    return {
      ok: false,
      status: 503,
      errorKind: isAbort ? "timeout" : "network",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function callSupabaseRpc<T>(
  fnName: string,
  params: Record<string, unknown>,
  options: SupabaseCallOptions = {}
): Promise<
  { ok: true; data: T } | { ok: false; status: number; errorKind: SupabaseErrorKind }
> {
  return callSupabaseRest<T>(
    `rpc/${encodeURIComponent(fnName)}`,
    {
      method: "POST",
      body: JSON.stringify(params),
    },
    options
  );
}
