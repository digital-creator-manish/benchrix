export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetMs: number;
  retryAfterSeconds: number;
}

export interface RateLimiterOptions {
  limit?: number;
  windowMs?: number;
  maxTrackedKeys?: number;
}

/**
 * Resolves the client IP across Cloudflare edge headers and standard VPS reverse
 * proxies (Nginx, Caddy, Envoy, ALB).
 */
export function resolveClientIp(request: Request): string {
  const cfConnectingIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfConnectingIp) return cfConnectingIp;

  const xForwardedFor = request.headers.get('x-forwarded-for');
  if (xForwardedFor) {
    const firstIp = xForwardedFor.split(',')[0]?.trim();
    if (firstIp) return firstIp;
  }

  const xRealIp = request.headers.get('x-real-ip')?.trim();
  if (xRealIp) return xRealIp;

  return 'unknown';
}

export class SlidingWindowRateLimiter {
  private readonly limit: number;
  private readonly windowMs: number;
  private readonly maxTrackedKeys: number;
  private readonly store = new Map<string, number[]>();

  constructor(options: RateLimiterOptions = {}) {
    this.limit = options.limit ?? 30;
    this.windowMs = options.windowMs ?? 60_000;
    this.maxTrackedKeys = options.maxTrackedKeys ?? 5000;
  }

  check(key: string, now = Date.now()): RateLimitResult {
    const windowStart = now - this.windowMs;
    const existing = this.store.get(key) ?? [];
    const active = existing.filter((ts) => ts > windowStart);

    if (active.length >= this.limit) {
      this.store.set(key, active);
      const oldest = active[0] ?? now;
      const resetMs = Math.max(0, oldest + this.windowMs - now);
      return {
        allowed: false,
        limit: this.limit,
        remaining: 0,
        resetMs,
        retryAfterSeconds: Math.max(1, Math.ceil(resetMs / 1000)),
      };
    }

    active.push(now);
    // Refresh insertion order for simple LRU eviction if store exceeds maxTrackedKeys
    this.store.delete(key);
    this.store.set(key, active);

    if (this.store.size > this.maxTrackedKeys) {
      this.prune(windowStart);
    }

    const oldest = active[0] ?? now;
    const resetMs = Math.max(0, oldest + this.windowMs - now);
    return {
      allowed: true,
      limit: this.limit,
      remaining: Math.max(0, this.limit - active.length),
      resetMs,
      retryAfterSeconds: 0,
    };
  }

  private prune(windowStart: number): void {
    for (const [k, timestamps] of this.store.entries()) {
      const valid = timestamps.filter((ts) => ts > windowStart);
      if (valid.length === 0) {
        this.store.delete(k);
      } else {
        this.store.set(k, valid);
      }
      if (this.store.size <= this.maxTrackedKeys * 0.8) {
        break;
      }
    }
    while (this.store.size > this.maxTrackedKeys) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      this.store.delete(oldestKey);
    }
  }

  reset(): void {
    this.store.clear();
  }
}

export const apiRateLimiter = new SlidingWindowRateLimiter({
  limit: 30,
  windowMs: 60_000,
});

export function buildRateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    'X-RateLimit-Limit': String(result.limit),
    'X-RateLimit-Remaining': String(result.remaining),
    'X-RateLimit-Reset': String(Math.ceil(result.resetMs / 1000)),
  };
  if (!result.allowed) {
    headers['Retry-After'] = String(result.retryAfterSeconds);
  }
  return headers;
}
