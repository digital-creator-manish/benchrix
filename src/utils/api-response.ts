import { apiRateLimiter, buildRateLimitHeaders, resolveClientIp, type RateLimitResult } from './rate-limit';
import { SsrfGuardError } from './ssrf-guard';

export function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    },
  });
}

export function applyRateLimit(request: Request): { blockedResponse: Response | null; rateHeaders: Record<string, string> } {
  const clientIp = resolveClientIp(request);
  const result: RateLimitResult = apiRateLimiter.check(clientIp);
  const rateHeaders = buildRateLimitHeaders(result);
  if (!result.allowed) {
    return {
      blockedResponse: jsonResponse(
        {
          error: 'Rate limit exceeded. Maximum 30 requests per minute per client IP.',
          code: 'RATE_LIMITED',
          retryAfterSeconds: result.retryAfterSeconds,
        },
        429,
        rateHeaders,
      ),
      rateHeaders,
    };
  }
  return { blockedResponse: null, rateHeaders };
}

export async function parseJsonBody<T>(request: Request): Promise<T> {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new SsrfGuardError('INVALID_URL', 'Content-Type must be application/json.', 415);
  }
  const raw = await request.text();
  if (!raw.trim()) {
    throw new SsrfGuardError('INVALID_URL', 'Request body must not be empty.', 400);
  }
  if (raw.length > 64 * 1024) {
    throw new SsrfGuardError('BODY_TOO_LARGE', 'Request payload exceeds 64 KB limit.', 413);
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new SsrfGuardError('INVALID_URL', 'Malformed JSON request body.', 400);
  }
}

export function errorResponse(err: unknown, extraHeaders: Record<string, string> = {}): Response {
  if (err instanceof SsrfGuardError) {
    return jsonResponse(
      {
        error: err.message,
        code: err.code,
      },
      err.statusCode,
      extraHeaders,
    );
  }
  const message = err instanceof Error ? err.message : 'Unexpected internal error.';
  return jsonResponse(
    {
      error: message,
      code: 'INTERNAL_ERROR',
    },
    500,
    extraHeaders,
  );
}
