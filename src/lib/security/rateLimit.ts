import { createHash } from "node:crypto";
import {
  callSupabaseRpc,
  isSupabaseConfigured,
  type SupabaseCallOptions,
} from "../supabase/server";

export type RateLimitScope = "ai" | "report" | "price_alert" | "call_request";

export interface RateLimitRule {
  windowSeconds: number;
  maxRequests: number;
}

export const RATE_LIMIT_RULES: Record<RateLimitScope, RateLimitRule> = {
  ai: {
    windowSeconds: 600, // 10 minutes
    maxRequests: 10,
  },
  report: {
    windowSeconds: 900, // 15 minutes
    maxRequests: 10,
  },
  price_alert: {
    windowSeconds: 900, // 15 minutes
    maxRequests: 10,
  },
  call_request: {
    windowSeconds: 900, // 15 minutes
    maxRequests: 10,
  },
};

export type RateLimitResult =
  | {
      ok: true;
      remaining: number;
      backend: "supabase" | "dev_memory";
    }
  | {
      ok: false;
      status: 429 | 503;
      code: "rate_limited" | "rate_limit_unavailable";
      retryAfterSeconds?: number;
      message: string;
    };

export type TrustedProxyPlatform =
  | "none"
  | "vercel"
  | "cloudflare"
  | "reverse_proxy";

export interface RateLimitOptions extends SupabaseCallOptions {
  nodeEnv?: string;
  allowDevFallback?: boolean;
  nowMs?: number;
  trustedPlatform?: TrustedProxyPlatform;
}

const devMemoryBuckets = new Map<
  string,
  { windowStartMs: number; count: number }
>();

export function resetDevMemoryRateLimits(): void {
  devMemoryBuckets.clear();
}

export function getTrustedProxyPlatform(
  override?: TrustedProxyPlatform
): TrustedProxyPlatform {
  if (override) return override;
  const configured = process.env.TRUSTED_PROXY_PLATFORM?.trim().toLowerCase();
  if (
    configured === "vercel" ||
    configured === "cloudflare" ||
    configured === "reverse_proxy" ||
    configured === "none"
  ) {
    return configured;
  }
  if (process.env.VERCEL === "1") {
    return "vercel";
  }
  return "none";
}

function isPlausibleIp(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) return false;
  return /^[0-9a-fA-F:.]+$/.test(trimmed);
}

/**
 * Extracts a client IP strictly according to the verified deployment edge
 * platform so clients cannot spoof unvalidated headers (such as arbitrary
 * `x-forwarded-for`, `cf-connecting-ip`, or `x-vercel-forwarded-for` values
 * outside their matching platform).
 *
 * When `TRUSTED_PROXY_PLATFORM` is "none" / unset (outside Vercel), all
 * forwarded headers are ignored and callers share an `"unknown-client"`
 * bucket rather than allowing IP-rotation bypasses via spoofed headers.
 */
export function extractClientIp(
  request: Request,
  trustedPlatform?: TrustedProxyPlatform
): string {
  const platform = getTrustedProxyPlatform(trustedPlatform);

  if (platform === "vercel") {
    const vercelIp = request.headers.get("x-vercel-forwarded-for");
    if (vercelIp) {
      const first = vercelIp.split(",")[0]?.trim() ?? "";
      if (isPlausibleIp(first)) return first;
    }
    return "unknown-client";
  }

  if (platform === "cloudflare") {
    const cfIp = request.headers.get("cf-connecting-ip");
    if (cfIp && isPlausibleIp(cfIp)) {
      return cfIp.trim();
    }
    return "unknown-client";
  }

  if (platform === "reverse_proxy") {
    const realIp = request.headers.get("x-real-ip");
    if (realIp && isPlausibleIp(realIp)) {
      return realIp.trim();
    }
    return "unknown-client";
  }

  return "unknown-client";
}

/**
 * Hashes the IP address with SHA-256 so raw client IPs are never stored in the database.
 */
export function hashRateLimitKey(scope: RateLimitScope, ip: string): string {
  const salt =
    process.env.RATE_LIMIT_SALT?.trim() || "meterline-rate-limit-v1";
  const digest = createHash("sha256")
    .update(`${scope}:${ip}:${salt}`)
    .digest("hex")
    .slice(0, 32);
  return `${scope}:${digest}`;
}

export async function checkIpRateLimit(
  request: Request,
  scope: RateLimitScope,
  options: RateLimitOptions = {}
): Promise<RateLimitResult> {
  const rule = RATE_LIMIT_RULES[scope];
  const ip = extractClientIp(request, options.trustedPlatform);
  const hashedKey = hashRateLimitKey(scope, ip);
  const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV ?? "development";
  const allowDevFallback =
    options.allowDevFallback ??
    process.env.ALLOW_DEV_IN_MEMORY_LIMITS === "true";

  const hasDb = Boolean(options.config) || isSupabaseConfigured();

  if (hasDb) {
    const rpcResult = await callSupabaseRpc<
      Array<{
        allowed: boolean;
        current_count: number;
        retry_after_seconds: number;
      }>
    >(
      "check_and_increment_rate_limit",
      {
        p_key: hashedKey,
        p_window_seconds: rule.windowSeconds,
        p_max_requests: rule.maxRequests,
      },
      options
    );

    if (!rpcResult.ok || !Array.isArray(rpcResult.data) || !rpcResult.data[0]) {
      return {
        ok: false,
        status: 503,
        code: "rate_limit_unavailable",
        message:
          "Rate-limiting service is temporarily unavailable. Manual workload entry and local cost analysis remain available.",
      };
    }

    const row = rpcResult.data[0];
    if (!row.allowed) {
      return {
        ok: false,
        status: 429,
        code: "rate_limited",
        retryAfterSeconds: row.retry_after_seconds || rule.windowSeconds,
        message:
          scope === "ai"
            ? "Too many AI extraction requests from your network. Please wait a few minutes and try again, or use manual entry below."
            : scope === "price_alert"
              ? "Too many price-alert signup requests from your network. Please wait a few minutes before trying again."
              : scope === "call_request"
                ? "Too many call request submissions from your network. Please wait a few minutes before trying again."
                : "Too many report submissions from your network. Please wait a few minutes before trying again.",
      };
    }

    return {
      ok: true,
      remaining: Math.max(0, rule.maxRequests - row.current_count),
      backend: "supabase",
    };
  }

  // Production must NEVER fall back to per-instance memory.
  if (nodeEnv !== "production" && allowDevFallback) {
    const nowMs = options.nowMs ?? Date.now();
    const existing = devMemoryBuckets.get(hashedKey);
    const windowMs = rule.windowSeconds * 1000;

    if (!existing || nowMs - existing.windowStartMs >= windowMs) {
      devMemoryBuckets.set(hashedKey, { windowStartMs: nowMs, count: 1 });
      return {
        ok: true,
        remaining: rule.maxRequests - 1,
        backend: "dev_memory",
      };
    }

    if (existing.count >= rule.maxRequests) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((windowMs - (nowMs - existing.windowStartMs)) / 1000)
      );
      return {
        ok: false,
        status: 429,
        code: "rate_limited",
        retryAfterSeconds,
        message:
          scope === "ai"
            ? "Too many AI extraction requests from your network. Please wait a few minutes and try again, or use manual entry below."
            : scope === "price_alert"
              ? "Too many price-alert signup requests from your network. Please wait a few minutes before trying again."
              : scope === "call_request"
                ? "Too many call request submissions from your network. Please wait a few minutes before trying again."
                : "Too many report submissions from your network. Please wait a few minutes before trying again.",
      };
    }

    existing.count += 1;
    return {
      ok: true,
      remaining: Math.max(0, rule.maxRequests - existing.count),
      backend: "dev_memory",
    };
  }

  return {
    ok: false,
    status: 503,
    code: "rate_limit_unavailable",
    message:
      "Rate-limiting storage is not configured on this server. Manual workload entry and local cost analysis remain available.",
  };
}
