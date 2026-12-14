import { describe, expect, it } from 'vitest';
import { ADSENSE_PLACEHOLDER_ID, getAdsTxtAccountId, normalizeAdsenseClientId } from '../src/config/site';
import { buildCanonicalUrl } from '../src/utils/url';
import { calculateModelCosts, estimateTokens } from '../src/utils/llm-pricing';
import {
  inspectDomainDnsAndEmailAuth,
  normalizeDomainInput,
  parseDmarcRecord,
  parseSpfRecord,
} from '../src/utils/dns-auth';
import { auditHttpHeaders, parseCspDirectives } from '../src/utils/http-headers';
import {
  bytesToBase64Url,
  decodeJwt,
  verifyJwtWithJwk,
  verifyJwtWithPem,
} from '../src/utils/jwt';
import { parseHtmlMetaAndSchema } from '../src/utils/meta-schema';
import { convertJsonToTypeScriptAndZod } from '../src/utils/json-to-ts';
import { evaluateCronExpression } from '../src/utils/cron';
import { analyzeRegexRedos, executeRegexTest } from '../src/utils/regex-analyzer';

describe('Canonical URL Hygiene & AdSense Env Normalization', () => {
  it('strips query parameters and normalizes trailing slashes', () => {
    expect(buildCanonicalUrl('https://benchrix.com/', '/?utm_source=x')).toBe('https://benchrix.com/');
    expect(buildCanonicalUrl('https://benchrix.com', '/tools/regex-tester/?foo=bar')).toBe(
      'https://benchrix.com/tools/regex-tester',
    );
    expect(buildCanonicalUrl('https://benchrix.com', '/about///')).toBe('https://benchrix.com/about');
  });

  it('normalizes AdSense publisher IDs from env for both script tags and ads.txt', () => {
    expect(normalizeAdsenseClientId(undefined)).toBe(ADSENSE_PLACEHOLDER_ID);
    expect(normalizeAdsenseClientId('')).toBe(ADSENSE_PLACEHOLDER_ID);
    expect(normalizeAdsenseClientId('ca-pub-3335310516525788')).toBe('ca-pub-3335310516525788');
    expect(normalizeAdsenseClientId('pub-3335310516525788')).toBe('ca-pub-3335310516525788');
    expect(normalizeAdsenseClientId('3335310516525788')).toBe('ca-pub-3335310516525788');
    expect(getAdsTxtAccountId('ca-pub-3335310516525788')).toBe('pub-3335310516525788');
  });
});

describe('Tool 1 — LLM Token & Cost Calculator', () => {
  it('estimates tokens across prose, JSON, and empty input', () => {
    expect(estimateTokens('').estimatedTokens).toBe(0);
    const jsonEst = estimateTokens('{"model":"gpt-4.1","temperature":0.2,"stream":true}');
    expect(jsonEst.estimatedTokens).toBeGreaterThan(8);
    expect(jsonEst.chars).toBeGreaterThan(20);
  });

  it('computes cached prompt savings and 30-day projections accurately', () => {
    const rows = calculateModelCosts({
      inputTokens: 1_000_000,
      outputTokens: 0,
      cachedReadRatioPct: 50,
      dailyRequests: 1,
    });
    const gpt41 = rows.find((r) => r.model.id === 'gpt-4.1')!;
    // 500k * $2 + 500k * $0.5 = $1.25/request -> $37.50 / 30d
    expect(gpt41.perRequestUsd).toBeCloseTo(1.25, 6);
    expect(gpt41.monthlyUsd).toBeCloseTo(37.5, 4);
    expect(gpt41.monthlyCacheSavingsUsd).toBeCloseTo(22.5, 4);
  });
});

describe('Tool 2 — DNS & Email Auth Checker', () => {
  it('normalizes domain input and rejects internal hosts', () => {
    expect(normalizeDomainInput('https://Example.COM/path')).toBe('example.com');
    expect(() => normalizeDomainInput('localhost')).toThrow();
    expect(() => normalizeDomainInput('service.internal')).toThrow();
  });

  it('counts RFC 7208 SPF lookups and flags >10 PermError', () => {
    const okSpf = parseSpfRecord('v=spf1 ip4:192.0.2.0/24 include:_spf.google.com mx -all');
    expect(okSpf.directLookupCount).toBe(2);
    expect(okSpf.status).toBe('pass');

    const badSpf = parseSpfRecord(
      'v=spf1 include:a.com include:b.com include:c.com include:d.com include:e.com include:f.com include:g.com include:h.com include:i.com include:j.com include:k.com -all',
    );
    expect(badSpf.recursiveLookupCount).toBe(11);
    expect(badSpf.status).toBe('fail');
  });

  it('parses DMARC policy tags and computes recursive SPF counts', async () => {
    const dmarc = parseDmarcRecord('v=DMARC1; p=reject; pct=100; adkim=s; rua=mailto:dmarc@example.com');
    expect(dmarc.status).toBe('pass');
    expect(dmarc.policy).toBe('reject');

    const mocked = await inspectDomainDnsAndEmailAuth('example.com', 's1', async (name, type) => {
      if (name === 'example.com' && type === 'TXT') {
        return [{ name, type, ttl: 300, data: 'v=spf1 include:spf.vendor.com -all' }];
      }
      if (name === 'spf.vendor.com' && type === 'TXT') {
        return [{ name, type, ttl: 300, data: 'v=spf1 a mx ip4:198.51.100.1 -all' }];
      }
      if (name === '_dmarc.example.com' && type === 'TXT') {
        return [{ name, type, ttl: 300, data: 'v=DMARC1; p=none; rua=mailto:agg@example.com' }];
      }
      return [];
    });
    // 1 (include:spf.vendor.com) + 2 (a + mx inside vendor) = 3
    expect(mocked.spf.recursiveLookupCount).toBe(3);
    expect(mocked.dmarc.status).toBe('warn');
  });
});

describe('Tool 3 — HTTP Header Inspector', () => {
  it('parses CSP directives and grades hardened security headers A+', () => {
    const directives = parseCspDirectives("default-src 'self'; script-src 'self' 'unsafe-inline'");
    expect(directives).toHaveLength(2);
    expect(directives[1]!.warnings.length).toBeGreaterThan(0);

    const audit = auditHttpHeaders('https://benchrix.com/', {
      'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
      'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=()',
      'Access-Control-Allow-Origin': 'https://benchrix.com',
      'Cache-Control': 'public, s-maxage=3600',
    });
    expect(audit.grade).toBe('A+');
    expect(audit.score).toBe(100);
    expect(audit.corsHeaders['access-control-allow-origin']).toBe('https://benchrix.com');
  });
});

describe('Tool 4 — JWT Decoder & Web Crypto Verifier', () => {
  it('decodes JWT timestamps and verifies live ES256 signatures via PEM and JWK', async () => {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const now = Math.floor(Date.now() / 1000);
    const enc = new TextEncoder();
    const h = bytesToBase64Url(enc.encode(JSON.stringify({ alg: 'ES256', typ: 'JWT', kid: 'k1' })));
    const p = bytesToBase64Url(enc.encode(JSON.stringify({ sub: 'u1', iat: now, exp: now + 600 })));
    const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, enc.encode(`${h}.${p}`));
    const token = `${h}.${p}.${bytesToBase64Url(new Uint8Array(sig))}`;

    const decoded = decodeJwt(token, now);
    expect(decoded.alg).toBe('ES256');
    expect(decoded.status).toBe('valid-time');

    const jwk = await crypto.subtle.exportKey('jwk', kp.publicKey);
    const jwkRes = await verifyJwtWithJwk(token, jwk);
    expect(jwkRes.verified).toBe(true);

    const spki = await crypto.subtle.exportKey('spki', kp.publicKey);
    const pem = `-----BEGIN PUBLIC KEY-----\n${Buffer.from(spki).toString('base64')}\n-----END PUBLIC KEY-----`;
    const pemRes = await verifyJwtWithPem(token, pem);
    expect(pemRes.verified).toBe(true);

    // Tampered payload fails verification
    const tampered = `${h}.${bytesToBase64Url(enc.encode(JSON.stringify({ sub: 'admin', iat: now, exp: now + 600 })))}.${bytesToBase64Url(new Uint8Array(sig))}`;
    const failRes = await verifyJwtWithPem(tampered, pem);
    expect(failRes.verified).toBe(false);
  });
});

describe('Tool 5 — Meta & JSON-LD Schema Validator', () => {
  it('extracts meta tags, canonical, and detects broken JSON-LD blocks', () => {
    const html = `<!doctype html><html><head>
      <title>Benchrix Diagnostic Platform for Engineers</title>
      <meta name="description" content="Production stateless developer utilities and authoritative technical references for modern cloud infrastructure teams." />
      <link rel="canonical" href="https://benchrix.com/tools" />
      <meta name="robots" content="index, follow" />
      <meta property="og:title" content="Benchrix" />
      <meta name="twitter:card" content="summary" />
      <script type="application/ld+json">{"@context":"https://schema.org","@type":"SoftwareApplication","name":"Benchrix"}</script>
      <script type="application/ld+json">{"@context":"https://schema.org", broken}</script>
    </head></html>`;

    const parsed = parseHtmlMetaAndSchema(html, 'all');
    expect(parsed.titleStatus).toBe('pass');
    expect(parsed.descriptionStatus).toBe('pass');
    expect(parsed.canonical).toBe('https://benchrix.com/tools');
    expect(parsed.xRobotsTag).toBe('all');
    expect(parsed.openGraph['og:title']).toBe('Benchrix');
    expect(parsed.jsonLdBlocks).toHaveLength(2);
    expect(parsed.jsonLdBlocks[0]!.validJson).toBe(true);
    expect(parsed.jsonLdBlocks[0]!.types).toEqual(['SoftwareApplication']);
    expect(parsed.jsonLdBlocks[1]!.validJson).toBe(false);
  });
});

describe('Tool 6 — JSON to TypeScript & Zod', () => {
  it('merges heterogeneous arrays and generates matching TS and Zod output', () => {
    const sample = JSON.stringify({
      id: 1,
      nickname: null,
      items: [
        { code: 'A', qty: 2 },
        { code: 'B', qty: 1, note: 'rush' },
      ],
    });
    const out = convertJsonToTypeScriptAndZod(sample, {
      rootName: 'OrderPayload',
      declarationStyle: 'interface',
      makeOptionalNullable: false,
    });
    expect(out.typescript).toContain('export interface OrderPayload');
    expect(out.typescript).toContain('note?: string;');
    expect(out.zodSchema).toContain('z.object({');
    expect(out.zodSchema).toContain('note: z.string().optional()');
  });
});

describe('Tool 7 — Cron Expression Builder', () => {
  it('computes next 10 runs for 5-field POSIX and 6-field Quartz / EventBridge', () => {
    const posix = evaluateCronExpression('*/15 9-17 * * 1-5', 'posix-5', new Date('2026-12-14T08:50:00Z'));
    expect(posix.valid).toBe(true);
    expect(posix.nextRuns).toHaveLength(10);
    expect(posix.nextRuns[0]!.utcIso).toBe('2026-12-14T09:00:00.000Z');

    const quartz = evaluateCronExpression('0/30 0 12 ? * MON-FRI', 'quartz-6-sec', new Date('2026-12-14T11:59:45Z'));
    expect(quartz.valid).toBe(true);
    expect(quartz.nextRuns[0]!.utcIso).toBe('2026-12-14T12:00:00.000Z');
    expect(quartz.nextRuns[1]!.utcIso).toBe('2026-12-14T12:00:30.000Z');

    const eb = evaluateCronExpression('0 12 * * ? 2026-2030', 'eventbridge-6-year', new Date('2026-12-14T11:00:00Z'));
    expect(eb.valid).toBe(true);
    expect(eb.nextRuns).toHaveLength(10);
    expect(eb.nextRuns[0]!.utcIso).toBe('2026-12-14T12:00:00.000Z');
  });
});

describe('Tool 8 — Regex Tester & ReDoS Static Analyzer', () => {
  it('extracts matches and capture groups and detects nested quantifiers', () => {
    const res = executeRegexTest('(\\w+)=(\\d+)', 'g', 'a=10 b=20');
    expect(res.valid).toBe(true);
    expect(res.matches).toHaveLength(2);
    expect(res.matches[0]!.groups).toEqual(['a', '10']);
    expect(res.redos.risk).toBe('low');

    expect(analyzeRegexRedos('^([a-z0-9]+)+$').risk).toBe('high');
    expect(analyzeRegexRedos('(a|ab)+$').risk).toBe('high');
    expect(analyzeRegexRedos('^[a-z0-9]+(?:-[a-z0-9]+)*$').risk).toBe('low');
  });
});
