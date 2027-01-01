import { describe, expect, it } from 'vitest';
import { ADSENSE_PLACEHOLDER_ID, getAdsTxtAccountId, normalizeAdsenseClientId } from '../src/config/site';
import { buildCanonicalUrl } from '../src/utils/url';
import { calculateModelCosts, estimateTokens } from '../src/utils/llm-pricing';
import {
  bytesToBase64Url,
  decodeJwt,
  verifyJwtWithJwk,
  verifyJwtWithPem,
} from '../src/utils/jwt';
import { convertJsonToTypeScriptAndZod } from '../src/utils/json-to-ts';
import { evaluateCronExpression } from '../src/utils/cron';
import { analyzeRegexRedos, executeRegexTest } from '../src/utils/regex-analyzer';
import { diffJson, formatJson } from '../src/utils/json-formatter';
import { decodeBase64, decodeUrl, encodeBase64, encodeUrl, parseUrlParams } from '../src/utils/base64-url';
import { convertTimestampInput, formatRelativeTime } from '../src/utils/timestamp';
import { computeHash, computeHmac, generatePassword, generateUuids } from '../src/utils/uuid-hash';
import { computeLineDiff } from '../src/utils/text-diff';
import { checkColorContrast, parseColor } from '../src/utils/color-contrast';
import { getMarkdownStats, renderMarkdown } from '../src/utils/markdown';
import { jsonToYaml, yamlToJson } from '../src/utils/yaml-json';
import {
  buildUrlFromState,
  parseEditableUrl,
  sortQueryParams,
  stripTrackingParams,
} from '../src/utils/url-editor';
import { formatSql, minifySql } from '../src/utils/sql-formatter';
import { ALL_TOOLS } from '../src/data/tools';
import {
  buildGuideMetaDescription,
  getLatestLastReviewed,
  getRelatedTools,
} from '../src/utils/seo';

describe('Canonical URL Hygiene & AdSense Env Normalization', () => {
  it('strips query parameters and normalizes trailing slashes', () => {
    expect(buildCanonicalUrl('https://benchrix.com/', '/?utm_source=x')).toBe('https://benchrix.com/');
    expect(buildCanonicalUrl('https://benchrix.com', '/tools/regex-tester/?foo=bar')).toBe(
      'https://benchrix.com/tools/regex-tester',
    );
    expect(buildCanonicalUrl('https://benchrix.com', '/about///')).toBe('https://benchrix.com/about');
    expect(buildCanonicalUrl('https://benchrix.com', '/about.html')).toBe('https://benchrix.com/about');
    expect(buildCanonicalUrl('https://benchrix.com', '/privacy-policy.html/')).toBe(
      'https://benchrix.com/privacy-policy',
    );
    expect(buildCanonicalUrl('https://benchrix.com', '/guides.html?ref=nav#top')).toBe('https://benchrix.com/guides');
    expect(buildCanonicalUrl('https://benchrix.com', '/index.html')).toBe('https://benchrix.com/');
    expect(buildCanonicalUrl('https://benchrix.com', '/guides/index.html')).toBe('https://benchrix.com/guides');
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

describe('JSON Formatter, Validator & Diff', () => {
  it('formats, sorts keys, minifies, and reports syntax errors with position', () => {
    const formatted = formatJson('{"b":1,"a":2}', { indent: 2, sortKeys: true });
    expect(formatted.valid).toBe(true);
    expect(formatted.output).toBe('{\n  "a": 2,\n  "b": 1\n}');
    expect(formatted.stats?.keys).toBe(2);

    const minified = formatJson('{\n  "a": 1,\n  "b": 2\n}', { minify: true });
    expect(minified.valid).toBe(true);
    expect(minified.output).toBe('{"a":1,"b":2}');

    const invalid = formatJson('{"a": }');
    expect(invalid.valid).toBe(false);
    expect(invalid.error).toBeTruthy();
  });

  it('diffs JSON structurally independent of key order', () => {
    const same = diffJson('{"b":1,"a":2}', '{"a":2,"b":1}');
    expect(same.valid).toBe(true);
    expect(same.entries).toHaveLength(0);

    const diff = diffJson('{"a":1,"removed":true}', '{"a":2,"added":"yes"}');
    expect(diff.valid).toBe(true);
    expect(diff.entries.map((e) => `${e.kind}:${e.path}`)).toEqual([
      'changed:a',
      'added:added',
      'removed:removed',
    ]);
  });
});

describe('Base64 & URL Encoder / Decoder', () => {
  it('round-trips UTF-8 text in standard and URL-safe Base64', () => {
    const text = 'Benchrix UTF-8: cafe / naive + test?';
    const std = encodeBase64(text, false);
    expect(std.ok).toBe(true);
    expect(decodeBase64(std.output).output).toBe(text);

    const safe = encodeBase64(text, true);
    expect(safe.ok).toBe(true);
    expect(safe.output).not.toMatch(/[+/=]/);
    expect(decodeBase64(safe.output).output).toBe(text);
  });

  it('encodes/decodes URL components and parses query parameters', () => {
    const enc = encodeUrl('a=1&b=hello world', 'component');
    expect(enc.ok).toBe(true);
    expect(decodeUrl(enc.output, 'component').output).toBe('a=1&b=hello world');

    const parsed = parseUrlParams('https://benchrix.com/tools?q=json+diff&sort=top#results');
    expect(parsed.valid).toBe(true);
    expect(parsed.origin).toBe('https://benchrix.com');
    expect(parsed.hash).toBe('#results');
    expect(parsed.params).toEqual([
      { key: 'q', value: 'json diff' },
      { key: 'sort', value: 'top' },
    ]);
  });
});

describe('Timestamp & Timezone Converter', () => {
  it('detects seconds vs milliseconds and parses ISO strings', () => {
    const nowMs = Date.UTC(2026, 11, 19, 12, 0, 0);
    const sec = convertTimestampInput('1766145600', 'UTC', nowMs);
    expect(sec.valid).toBe(true);
    expect(sec.unit).toBe('seconds');
    expect(sec.unixSeconds).toBe(1766145600);

    const ms = convertTimestampInput('1766145600000', 'UTC', nowMs);
    expect(ms.valid).toBe(true);
    expect(ms.unit).toBe('milliseconds');
    expect(ms.unixMs).toBe(1766145600000);

    const iso = convertTimestampInput('2026-12-19T12:00:00Z', 'Asia/Kolkata', nowMs);
    expect(iso.valid).toBe(true);
    expect(iso.unit).toBe('date-string');
    expect(iso.isoUtc).toBe('2026-12-19T12:00:00.000Z');
    expect(formatRelativeTime(nowMs - 120_000, nowMs)).toBe('2 minutes ago');
  });
});

describe('UUID, Password & Hash Generator', () => {
  it('generates UUID v4s, unbiased passwords, SHA-256 hashes, and HMACs', async () => {
    const uuids = generateUuids(3, true);
    expect(uuids).toHaveLength(3);
    for (const id of uuids) {
      expect(id).toMatch(/^[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/);
    }

    const pw = generatePassword({ length: 24, uppercase: true, lowercase: true, numbers: true, symbols: true });
    expect(pw.password).toHaveLength(24);
    expect(pw.strength).toBe('very-strong');

    const sha = await computeHash('benchrix', 'SHA-256');
    expect(sha).toMatch(/^[0-9a-f]{64}$/);

    const mac = await computeHmac('payload', 'secret', 'SHA-256');
    expect(mac).toMatch(/^[0-9a-f]{64}$/);
    expect(mac).not.toBe(await computeHash('payload', 'SHA-256'));
  });
});

describe('LLM Token & Cost Calculator', () => {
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
    expect(gpt41.perRequestUsd).toBeCloseTo(1.25, 6);
    expect(gpt41.monthlyUsd).toBeCloseTo(37.5, 4);
    expect(gpt41.monthlyCacheSavingsUsd).toBeCloseTo(22.5, 4);
  });
});

describe('JWT Decoder & Web Crypto Verifier', () => {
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

    const tampered = `${h}.${bytesToBase64Url(enc.encode(JSON.stringify({ sub: 'admin', iat: now, exp: now + 600 })))}.${bytesToBase64Url(new Uint8Array(sig))}`;
    const failRes = await verifyJwtWithPem(tampered, pem);
    expect(failRes.verified).toBe(false);
  });
});

describe('JSON to TypeScript & Zod', () => {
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

describe('Cron Expression Builder', () => {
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

describe('Regex Tester & ReDoS Static Analyzer', () => {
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

describe('Text Diff Checker', () => {
  it('computes line diffs and supports ignoreWhitespace and ignoreCase', () => {
    const diff = computeLineDiff('a\nb\nc', 'a\nx\nc');
    expect(diff.added).toBe(1);
    expect(diff.removed).toBe(1);
    expect(diff.unchanged).toBe(2);

    const wsDiff = computeLineDiff('  Hello   World  ', 'hello world', {
      ignoreWhitespace: true,
      ignoreCase: true,
    });
    expect(wsDiff.added).toBe(0);
    expect(wsDiff.removed).toBe(0);
    expect(wsDiff.unchanged).toBe(1);
  });
});

describe('Color Converter & WCAG Contrast Checker', () => {
  it('parses HEX/RGB/HSL and computes accurate contrast ratios', () => {
    const parsed = parseColor('#0f766e');
    expect(parsed?.hex).toBe('#0F766E');
    expect(parsed?.rgbString).toBe('rgb(15, 118, 110)');

    const bw = checkColorContrast('#000000', '#FFFFFF');
    expect(bw.valid).toBe(true);
    expect(bw.ratio).toBeCloseTo(21, 1);
    expect(bw.aaaNormal).toBe(true);

    const teal = checkColorContrast('#FFFFFF', '#0F766E');
    expect(teal.valid).toBe(true);
    expect(teal.aaNormal).toBe(true);

    expect(checkColorContrast('not-a-color', '#FFFFFF').valid).toBe(false);
  });
});

describe('Markdown Preview & Safe HTML Converter', () => {
  it('renders headings, code blocks, links, and escapes raw HTML and javascript: URLs', () => {
    const html = renderMarkdown('# Title\n\n<script>alert(1)</script>\n\n[Bad](javascript:alert(1)) [Good](https://benchrix.com) [Docs](https://example.com/my_page_name)');
    expect(html).toContain('<h1>Title</h1>');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('href="https://benchrix.com"');
    expect(html).toContain('href="https://example.com/my_page_name"');
    expect(html).not.toContain('<em>page</em>');

    const stats = getMarkdownStats('one two three four');
    expect(stats.words).toBe(4);
    expect(stats.readingMinutes).toBe(1);
  });
});

describe('YAML to JSON & JSON to YAML Converter', () => {
  it('converts nested YAML with lists, flow collections, comments, and block scalars to JSON', () => {
    const yaml = `# config
service: api
port: 443
enabled: true
tags: [edge, prod]
routes:
  - path: /health
    methods: [GET]
notes: |-
  line one
  line two`;
    const res = yamlToJson(yaml, { indent: 2 });
    expect(res.valid).toBe(true);
    const parsed = JSON.parse(res.output);
    expect(parsed).toEqual({
      service: 'api',
      port: 443,
      enabled: true,
      tags: ['edge', 'prod'],
      routes: [{ path: '/health', methods: ['GET'] }],
      notes: 'line one\nline two',
    });
  });

  it('rejects tab indentation and duplicate mapping keys with line numbers', () => {
    const tabbed = yamlToJson('a:\n\tb: 1');
    expect(tabbed.valid).toBe(false);
    expect(tabbed.error).toContain('Line 2');

    const dup = yamlToJson('a: 1\na: 2');
    expect(dup.valid).toBe(false);
    expect(dup.error).toContain('Duplicate key "a"');
  });

  it('round-trips JSON to YAML and quotes ambiguous string scalars', () => {
    const json = JSON.stringify({
      flag: 'true',
      norway: 'no',
      version: '1.20',
      multiline: 'alpha\nbeta',
      empty: [],
    });
    const yamlRes = jsonToYaml(json);
    expect(yamlRes.valid).toBe(true);
    expect(yamlRes.output).toContain('flag: "true"');
    expect(yamlRes.output).toContain('norway: "no"');
    expect(yamlRes.output).toContain('version: "1.20"');

    const back = yamlToJson(yamlRes.output);
    expect(back.valid).toBe(true);
    expect(JSON.parse(back.output)).toEqual(JSON.parse(json));
  });
});

describe('URL Parser & Query Parameter Editor', () => {
  it('parses URLs while preserving duplicate query keys and detects warnings', () => {
    const parsed = parseEditableUrl(
      'http://user:pass@example.com:8080/v1/items?tag=eu&tag=vip&utm_source=test&q=hello+world#top',
    );
    expect(parsed.valid).toBe(true);
    expect(parsed.protocol).toBe('http:');
    expect(parsed.hostname).toBe('example.com');
    expect(parsed.port).toBe('8080');
    expect(parsed.hash).toBe('#top');
    expect(parsed.params.map((p) => [p.key, p.value])).toEqual([
      ['tag', 'eu'],
      ['tag', 'vip'],
      ['utm_source', 'test'],
      ['q', 'hello world'],
    ]);
    expect(parsed.warnings.length).toBeGreaterThanOrEqual(3);

    const cleaned = stripTrackingParams(parsed.params);
    expect(cleaned.some((p) => p.key === 'utm_source')).toBe(false);
    expect(cleaned.filter((p) => p.key === 'tag')).toHaveLength(2);
  });

  it('rebuilds URLs in standard (+) and RFC 3986 (%20) encoding modes and sorts params', () => {
    const params = sortQueryParams([
      { id: '1', key: 'z', value: 'a b!' },
      { id: '2', key: 'a', value: '1' },
    ]);
    const std = buildUrlFromState({
      protocol: 'https:',
      username: '',
      password: '',
      hostname: 'benchrix.com',
      port: '',
      pathname: 'search',
      hash: 'list',
      params,
      encodeMode: 'standard',
    });
    expect(std.valid).toBe(true);
    expect(std.href).toBe('https://benchrix.com/search?a=1&z=a+b%21#list');

    const rfc = buildUrlFromState({
      protocol: 'https:',
      username: '',
      password: '',
      hostname: 'benchrix.com',
      port: '',
      pathname: '/search',
      hash: '',
      params,
      encodeMode: 'rfc3986',
    });
    expect(rfc.valid).toBe(true);
    expect(rfc.href).toBe('https://benchrix.com/search?a=1&z=a%20b%21');
  });
});

describe('SQL Formatter & Minifier', () => {
  it('formats clauses, preserves string literals and Postgres casts, and supports leading commas', () => {
    const raw = `select id, 'from select' as label, created_at::date from users where active = true and role = $1 order by id desc limit 10;`;
    const formatted = formatSql(raw, { dialect: 'postgresql', keywordCase: 'upper' });
    expect(formatted.output).toContain('SELECT');
    expect(formatted.output).toContain("'from select'");
    expect(formatted.output).toContain('created_at::date');
    expect(formatted.output).toContain('FROM users');
    expect(formatted.output).toContain('WHERE active = TRUE');
    expect(formatted.output).toContain('\n  AND role = $1');
    expect(formatted.stats.statements).toBe(1);

    const leading = formatSql('select a, b from t', { commaPosition: 'leading' });
    expect(leading.output).toContain('\n  , b');
  });

  it('minifies SQL while stripping comments and keeping string literals intact', () => {
    const raw = `-- header comment\nSELECT a, 'keep  spaces' /* inline */ FROM t WHERE x = 1;`;
    const min = minifySql(raw, 'postgresql');
    expect(min.output).toBe("SELECT a, 'keep  spaces' FROM t WHERE x = 1;");
    expect(min.stats.lines).toBe(1);
  });
});

describe('SEO Helpers (Descriptions, Related Tools, Sitemap lastmod)', () => {
  it('generates distinct <= 160 char guide descriptions that never duplicate tool descriptions', () => {
    for (const tool of ALL_TOOLS) {
      const desc = buildGuideMetaDescription(tool);
      expect(desc.length, `${tool.slug} guide description too long`).toBeLessThanOrEqual(160);
      expect(desc).not.toBe(tool.description);
      expect(desc.endsWith('FAQs.')).toBe(true);
    }
  });

  it('keeps all tool and guide SEO titles <= 60 chars and descriptions <= 160 chars and distinct', () => {
    for (const tool of ALL_TOOLS) {
      const toolTitle = `${tool.title} | Benchrix`;
      const guideTitle = `${tool.guideSeoTitle ?? tool.guideTitle} | Benchrix`;
      const guideDesc = tool.guideDescription ?? buildGuideMetaDescription(tool);

      expect(toolTitle.length, `${tool.slug} tool <title> (${toolTitle.length}c)`).toBeLessThanOrEqual(60);
      expect(guideTitle.length, `${tool.slug} guide <title> (${guideTitle.length}c)`).toBeLessThanOrEqual(60);
      expect(tool.description.length, `${tool.slug} tool description (${tool.description.length}c)`).toBeLessThanOrEqual(160);
      expect(guideDesc.length, `${tool.slug} guide description (${guideDesc.length}c)`).toBeLessThanOrEqual(160);
      expect(guideDesc, `${tool.slug} guide description duplicates tool description`).not.toBe(tool.description);
    }
  });

  it('selects related tools excluding the current tool and preferring shared tags/category', () => {
    const yaml = ALL_TOOLS.find((t) => t.slug === 'yaml-json-converter')!;
    const related = getRelatedTools(yaml, ALL_TOOLS, 4);
    expect(related).toHaveLength(4);
    expect(related.some((t) => t.slug === yaml.slug)).toBe(false);
    expect(related.some((t) => t.tags.includes('json'))).toBe(true);
  });

  it('returns the latest lastReviewed date across tools', () => {
    const latest = getLatestLastReviewed(
      [{ lastReviewed: '2026-12-13' }, { lastReviewed: '2026-12-25' }, { lastReviewed: '2026-12-19' }],
      '2026-12-13',
    );
    expect(latest).toBe('2026-12-25');
    expect(getLatestLastReviewed([], '2026-12-13')).toBe('2026-12-13');
  });
});
