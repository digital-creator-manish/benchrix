import { describe, expect, it } from 'vitest';
import {
  buildRateLimitHeaders,
  resolveClientIp,
  SlidingWindowRateLimiter,
} from '../src/utils/rate-limit';

describe('Rate Limiter — Client IP resolution', () => {
  it('prefers CF-Connecting-IP, then first X-Forwarded-For, then X-Real-IP, then unknown', () => {
    const cfReq = new Request('https://benchrix.com/api/dns-lookup', {
      headers: {
        'CF-Connecting-IP': '198.51.100.10',
        'X-Forwarded-For': '203.0.113.1, 10.0.0.1',
        'X-Real-IP': '192.0.2.5',
      },
    });
    expect(resolveClientIp(cfReq)).toBe('198.51.100.10');

    const xffReq = new Request('https://benchrix.com/api/dns-lookup', {
      headers: {
        'X-Forwarded-For': '203.0.113.7, 10.0.0.2',
        'X-Real-IP': '192.0.2.5',
      },
    });
    expect(resolveClientIp(xffReq)).toBe('203.0.113.7');

    const xriReq = new Request('https://benchrix.com/api/dns-lookup', {
      headers: { 'X-Real-IP': '192.0.2.99' },
    });
    expect(resolveClientIp(xriReq)).toBe('192.0.2.99');

    const emptyReq = new Request('https://benchrix.com/api/dns-lookup');
    expect(resolveClientIp(emptyReq)).toBe('unknown');
  });
});

describe('Rate Limiter — Sliding window enforcement', () => {
  it('allows up to 30 requests per 60s window and blocks the 31st until window slides', () => {
    const limiter = new SlidingWindowRateLimiter({ limit: 30, windowMs: 60_000 });
    const t0 = 1_700_000_000_000;

    for (let i = 0; i < 30; i++) {
      const res = limiter.check('198.51.100.5', t0 + i * 100);
      expect(res.allowed).toBe(true);
      expect(res.remaining).toBe(29 - i);
    }

    const blocked = limiter.check('198.51.100.5', t0 + 3500);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    const headers = buildRateLimitHeaders(blocked);
    expect(headers['Retry-After']).toBe(String(blocked.retryAfterSeconds));

    // After 60 seconds, oldest entries expire and requests succeed again
    const recovered = limiter.check('198.51.100.5', t0 + 60_001);
    expect(recovered.allowed).toBe(true);
  });
});
