import { siteConfig } from '../config/site';

export type SsrfErrorCode =
  | 'INVALID_URL'
  | 'DISALLOWED_PROTOCOL'
  | 'EMBEDDED_CREDENTIALS'
  | 'BLOCKED_HOST'
  | 'BLOCKED_IP'
  | 'DNS_FAILURE'
  | 'TOO_MANY_REDIRECTS'
  | 'TIMEOUT'
  | 'BODY_TOO_LARGE'
  | 'FETCH_FAILED';

export class SsrfGuardError extends Error {
  readonly code: SsrfErrorCode;
  readonly statusCode: number;

  constructor(code: SsrfErrorCode, message: string, statusCode = 400) {
    super(message);
    this.name = 'SsrfGuardError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export const MAX_REDIRECTS = 5;
export const DEFAULT_TIMEOUT_MS = 5000;
export const MAX_RESPONSE_BYTES = 512 * 1024; // 512 KB

const BLOCKED_HOST_EXACT = new Set([
  'localhost',
  'local',
  'internal',
  'arpa',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
]);

const BLOCKED_HOST_SUFFIXES = ['.localhost', '.local', '.internal', '.arpa', '.localhost.localdomain'];

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export function parseIpv4ToUint32(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let result = 0;
  for (const part of parts) {
    if (!/^(0|[1-9]\d{0,2})$/.test(part)) return null;
    const octet = Number(part);
    if (octet < 0 || octet > 255) return null;
    result = (result << 8) | octet;
  }
  return result >>> 0;
}

function isIpv4InCidr(ipNum: number, networkStr: string, prefixLen: number): boolean {
  const netNum = parseIpv4ToUint32(networkStr);
  if (netNum === null) return false;
  const mask = prefixLen === 0 ? 0 : (0xffffffff << (32 - prefixLen)) >>> 0;
  return (ipNum & mask) === (netNum & mask);
}

export function isBlockedIpv4(ip: string): boolean {
  const ipNum = parseIpv4ToUint32(ip);
  if (ipNum === null) return true;

  const blockedCidrs: Array<[string, number]> = [
    ['0.0.0.0', 8],       // Unspecified / "this network"
    ['10.0.0.0', 8],      // RFC1918 private
    ['100.64.0.0', 10],   // CGNAT RFC6598
    ['127.0.0.0', 8],     // Loopback
    ['169.254.0.0', 16],  // Link-local / Cloud metadata (169.254.169.254)
    ['172.16.0.0', 12],   // RFC1918 private
    ['192.0.0.0', 24],    // IETF protocol assignments
    ['192.0.2.0', 24],    // TEST-NET-1
    ['192.168.0.0', 16],  // RFC1918 private
    ['198.18.0.0', 15],   // Benchmarking
    ['198.51.100.0', 24], // TEST-NET-2
    ['203.0.113.0', 24],  // TEST-NET-3
    ['224.0.0.0', 4],     // Multicast
    ['240.0.0.0', 4],     // Reserved + 255.255.255.255 broadcast
  ];

  return blockedCidrs.some(([net, prefix]) => isIpv4InCidr(ipNum, net, prefix));
}

export function parseIpv6ToBigInt(rawIp: string): bigint | null {
  let ip = rawIp.trim().toLowerCase();
  if (ip.startsWith('[') && ip.endsWith(']')) {
    ip = ip.slice(1, -1);
  }
  if (!ip || ip.includes('%')) return null;

  const doubleColonParts = ip.split('::');
  if (doubleColonParts.length > 2) return null;

  const expandGroupTokens = (side: string): number[] | null => {
    if (side === '') return [];
    const tokens = side.split(':');
    const groups: number[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i]!;
      if (token.includes('.')) {
        // Embedded IPv4 allowed only as the final element
        if (i !== tokens.length - 1) return null;
        const ipv4 = parseIpv4ToUint32(token);
        if (ipv4 === null) return null;
        groups.push((ipv4 >>> 16) & 0xffff, ipv4 & 0xffff);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(token)) return null;
        groups.push(parseInt(token, 16));
      }
    }
    return groups;
  };

  let allGroups: number[];
  if (doubleColonParts.length === 2) {
    const left = expandGroupTokens(doubleColonParts[0]!);
    const right = expandGroupTokens(doubleColonParts[1]!);
    if (!left || !right) return null;
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    allGroups = [...left, ...new Array<number>(missing).fill(0), ...right];
  } else {
    const groups = expandGroupTokens(ip);
    if (!groups || groups.length !== 8) return null;
    allGroups = groups;
  }

  let value = 0n;
  for (const g of allGroups) {
    value = (value << 16n) | BigInt(g);
  }
  return value;
}

function uint32ToIpv4(num: number): string {
  return [
    (num >>> 24) & 0xff,
    (num >>> 16) & 0xff,
    (num >>> 8) & 0xff,
    num & 0xff,
  ].join('.');
}

function isIpv6InPrefix(value: bigint, prefixHex: string, prefixLen: number): boolean {
  const prefixVal = parseIpv6ToBigInt(prefixHex);
  if (prefixVal === null) return false;
  const shift = BigInt(128 - prefixLen);
  return (value >> shift) === (prefixVal >> shift);
}

export function isBlockedIpv6(rawIp: string): boolean {
  const value = parseIpv6ToBigInt(rawIp);
  if (value === null) return true;

  // Unspecified ::/128 and Loopback ::1/128
  if (value === 0n || value === 1n) return true;

  // IPv4-mapped (::ffff:0:0/96) and IPv4-compatible (::/96)
  if (isIpv6InPrefix(value, '::ffff:0:0', 96) || isIpv6InPrefix(value, '::', 96)) {
    const embeddedIpv4 = Number(value & 0xffffffffn) >>> 0;
    if (isBlockedIpv4(uint32ToIpv4(embeddedIpv4))) return true;
  }

  // NAT64 well-known prefix 64:ff9b::/96
  if (isIpv6InPrefix(value, '64:ff9b::', 96)) {
    const embeddedIpv4 = Number(value & 0xffffffffn) >>> 0;
    if (isBlockedIpv4(uint32ToIpv4(embeddedIpv4))) return true;
  }

  const blockedPrefixes: Array<[string, number]> = [
    ['100::', 64],       // Discard-only
    ['2001:db8::', 32],  // Documentation
    ['fc00::', 7],       // Unique local addresses (fc00::/7)
    ['fe80::', 10],      // Link-local (fe80::/10)
    ['fec0::', 10],      // Deprecated site-local
    ['ff00::', 8],       // Multicast
  ];

  return blockedPrefixes.some(([prefix, len]) => isIpv6InPrefix(value, prefix, len));
}

export function isBlockedIp(ip: string): boolean {
  const trimmed = ip.trim();
  if (!trimmed) return true;
  if (trimmed.includes(':') || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    return isBlockedIpv6(trimmed);
  }
  return isBlockedIpv4(trimmed);
}

/**
 * Detects non-standard numeric IP encodings (single decimal integer, hex 0x...,
 * octal leading zeros, or shorthand IPv4 like 127.1 or 192.168.1).
 */
export function hasNonStandardNumericIp(rawHost: string): boolean {
  const host = rawHost.toLowerCase().replace(/\.+$/, '');
  if (!host || host.startsWith('[')) return false;

  // Pure integer e.g. 2130706433 or 0
  if (/^\d+$/.test(host)) return true;

  // Pure hex literal e.g. 0x7f000001
  if (/^0x[0-9a-f]+$/.test(host)) return true;

  const segments = host.split('.');
  // Dot-separated segments where all segments look like decimal/octal/hex integers
  const allNumericLike = segments.every((seg) => /^(0x[0-9a-f]+|0[0-7]*|[1-9]\d*)$/i.test(seg));
  if (!allNumericLike) return false;

  // Shorthand IPv4 (2 or 3 segments like 127.1 or 10.0.1)
  if (segments.length !== 4) return true;

  // Any hex segment or leading-zero octal segment (e.g. 0177.0.0.1 or 0x7f.0.0.1)
  return segments.some((seg) => seg.startsWith('0x') || (seg.length > 1 && seg.startsWith('0')));
}

function extractRawAuthorityHost(rawUrl: string): string | null {
  const schemeMatch = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/([^/?#]*)/.exec(rawUrl.trim());
  if (!schemeMatch) return null;
  const authority = schemeMatch[1] ?? '';
  // Reject raw userinfo '@' before parsing so tricks like user@host@evil are caught
  const atIndex = authority.lastIndexOf('@');
  const hostPort = atIndex >= 0 ? authority.slice(atIndex + 1) : authority;
  if (hostPort.startsWith('[')) {
    const closeBracket = hostPort.indexOf(']');
    return closeBracket >= 0 ? hostPort.slice(0, closeBracket + 1) : hostPort;
  }
  const colonIndex = hostPort.indexOf(':');
  return colonIndex >= 0 ? hostPort.slice(0, colonIndex) : hostPort;
}

export function isBlockedHostname(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase().replace(/\.+$/, '');
  if (!normalized) return true;
  if (BLOCKED_HOST_EXACT.has(normalized)) return true;
  if (BLOCKED_HOST_SUFFIXES.some((suffix) => normalized.endsWith(suffix))) return true;
  return false;
}

export function validateUrlSyntax(rawUrl: string): URL {
  if (typeof rawUrl !== 'string') {
    throw new SsrfGuardError('INVALID_URL', 'URL must be a non-empty string.', 400);
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) {
    throw new SsrfGuardError('INVALID_URL', 'URL must be between 1 and 2048 characters.', 400);
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new SsrfGuardError('INVALID_URL', 'Malformed URL syntax.', 400);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new SsrfGuardError(
      'DISALLOWED_PROTOCOL',
      `Protocol "${parsed.protocol}" is not permitted. Only http: and https: are allowed.`,
      400,
    );
  }

  if (parsed.username !== '' || parsed.password !== '') {
    throw new SsrfGuardError(
      'EMBEDDED_CREDENTIALS',
      'URLs containing embedded credentials (user:pass@host) are rejected.',
      400,
    );
  }

  const rawHost = extractRawAuthorityHost(trimmed);
  if (!rawHost || hasNonStandardNumericIp(rawHost)) {
    throw new SsrfGuardError(
      'BLOCKED_HOST',
      'Non-standard numeric IP encodings and invalid hosts are rejected.',
      403,
    );
  }

  const host = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (!host || isBlockedHostname(host)) {
    throw new SsrfGuardError('BLOCKED_HOST', `Host "${parsed.hostname}" is restricted.`, 403);
  }

  if (hasNonStandardNumericIp(host)) {
    throw new SsrfGuardError('BLOCKED_HOST', 'Non-standard numeric IP host is restricted.', 403);
  }

  // Direct IP literal check (IPv4 or bracketed IPv6)
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || (host.startsWith('[') && host.endsWith(']')) || host.includes(':')) {
    if (isBlockedIp(host)) {
      throw new SsrfGuardError('BLOCKED_IP', `Target IP address "${host}" falls inside a blocked range.`, 403);
    }
  }

  return parsed;
}

export interface DohAnswer {
  name?: string;
  type?: number;
  TTL?: number;
  data?: string;
}

export interface DohJsonResponse {
  Status?: number;
  Answer?: DohAnswer[];
}

export type DnsResolver = (hostname: string) => Promise<string[]>;

export async function queryDohIps(
  hostname: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 3000,
): Promise<string[]> {
  const normalized = hostname.trim().toLowerCase().replace(/\.+$/, '');
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(normalized) || normalized.startsWith('[') || normalized.includes(':')) {
    const cleanIp = normalized.startsWith('[') && normalized.endsWith(']') ? normalized.slice(1, -1) : normalized;
    return [cleanIp];
  }

  const queryType = async (rrType: 'A' | 'AAAA', expectedCode: number): Promise<string[]> => {
    const endpoint = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(normalized)}&type=${rrType}`;
    const res = await fetchImpl(endpoint, {
      method: 'GET',
      headers: {
        Accept: 'application/dns-json',
        'User-Agent': siteConfig.userAgent,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      throw new SsrfGuardError('DNS_FAILURE', `DoH query failed with HTTP ${res.status}.`, 502);
    }
    const payload = (await res.json()) as DohJsonResponse;
    if (!Array.isArray(payload.Answer)) return [];
    return payload.Answer
      .filter((ans) => ans.type === expectedCode && typeof ans.data === 'string')
      .map((ans) => ans.data!.trim());
  };

  const [aResult, aaaaResult] = await Promise.allSettled([
    queryType('A', 1),
    queryType('AAAA', 28),
  ]);

  const ips: string[] = [];
  if (aResult.status === 'fulfilled') ips.push(...aResult.value);
  if (aaaaResult.status === 'fulfilled') ips.push(...aaaaResult.value);

  if (ips.length === 0) {
    throw new SsrfGuardError(
      'DNS_FAILURE',
      `Could not resolve public A or AAAA records for "${normalized}".`,
      502,
    );
  }

  return ips;
}

export async function validateHostnameDns(
  hostname: string,
  dnsResolver: DnsResolver = (host) => queryDohIps(host),
): Promise<string[]> {
  const cleanHost = hostname.trim().toLowerCase().replace(/\.+$/, '');
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(cleanHost) || cleanHost.startsWith('[') || cleanHost.includes(':')) {
    if (isBlockedIp(cleanHost)) {
      throw new SsrfGuardError('BLOCKED_IP', `Direct IP "${cleanHost}" is blocked.`, 403);
    }
    return [cleanHost.replace(/^\[|\]$/g, '')];
  }

  const resolvedIps = await dnsResolver(cleanHost);
  if (!resolvedIps || resolvedIps.length === 0) {
    throw new SsrfGuardError('DNS_FAILURE', `No DNS records found for "${cleanHost}".`, 502);
  }

  for (const ip of resolvedIps) {
    if (isBlockedIp(ip)) {
      throw new SsrfGuardError(
        'BLOCKED_IP',
        `Resolved IP "${ip}" for "${cleanHost}" belongs to a blocked network range.`,
        403,
      );
    }
  }

  return resolvedIps;
}

export interface RedirectHop {
  url: string;
  status: number;
  location: string | null;
  durationMs: number;
  headers: Record<string, string>;
}

export interface FetchWithLimitsOptions {
  method?: 'GET' | 'HEAD';
  headers?: Record<string, string>;
  maxRedirects?: number;
  maxBytes?: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  dnsResolver?: DnsResolver;
}

export interface FetchWithLimitsResult {
  initialUrl: string;
  finalUrl: string;
  status: number;
  statusText: string;
  headers: Record<string, string>;
  rawHeaders: Array<[string, string]>;
  bodyText: string;
  bodyBytes: number;
  redirects: RedirectHop[];
  totalDurationMs: number;
  resolvedIps: string[];
}

function headersToObject(headers: Headers): { map: Record<string, string>; raw: Array<[string, string]> } {
  const map: Record<string, string> = {};
  const raw: Array<[string, string]> = [];
  headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    raw.push([lower, value]);
    map[lower] = map[lower] ? `${map[lower]}, ${value}` : value;
  });
  return { map, raw };
}

async function readBodyWithByteLimit(response: Response, maxBytes: number): Promise<{ text: string; byteLength: number }> {
  const contentLengthHeader = response.headers.get('content-length');
  if (contentLengthHeader !== null) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      await response.body?.cancel();
      throw new SsrfGuardError(
        'BODY_TOO_LARGE',
        `Response Content-Length (${declared} bytes) exceeds the ${maxBytes} byte limit.`,
        413,
      );
    }
  }

  if (!response.body) {
    return { text: '', byteLength: 0 };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel();
          throw new SsrfGuardError(
            'BODY_TOO_LARGE',
            `Response body exceeded the ${maxBytes} byte (${Math.round(maxBytes / 1024)} KB) limit.`,
            413,
          );
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const text = new TextDecoder('utf-8', { fatal: false }).decode(combined);
  return { text, byteLength: totalBytes };
}

export async function fetchWithLimits(
  rawUrl: string,
  options: FetchWithLimitsOptions = {},
): Promise<FetchWithLimitsResult> {
  const method = options.method ?? 'GET';
  const maxRedirects = options.maxRedirects ?? MAX_REDIRECTS;
  const maxBytes = options.maxBytes ?? MAX_RESPONSE_BYTES;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchImpl = options.fetchImpl ?? fetch;
  const dnsResolver = options.dnsResolver ?? ((host: string) => queryDohIps(host, fetchImpl));

  const overallStart = performance.now();
  const redirects: RedirectHop[] = [];
  let currentUrlStr = validateUrlSyntax(rawUrl).toString();
  const initialUrl = currentUrlStr;
  let lastResolvedIps: string[] = [];

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const parsedUrl = validateUrlSyntax(currentUrlStr);
    lastResolvedIps = await validateHostnameDns(parsedUrl.hostname, dnsResolver);

    const hopStart = performance.now();
    let response: Response;
    try {
      response = await fetchImpl(parsedUrl.toString(), {
        method,
        headers: {
          'User-Agent': siteConfig.userAgent,
          ...options.headers,
        },
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      if (err instanceof SsrfGuardError) throw err;
      const isTimeout =
        err instanceof Error &&
        (err.name === 'TimeoutError' || err.name === 'AbortError' || /timeout|aborted/i.test(err.message));
      if (isTimeout) {
        throw new SsrfGuardError('TIMEOUT', `Upstream request timed out after ${timeoutMs} ms.`, 504);
      }
      const message = err instanceof Error ? err.message : 'Network error';
      throw new SsrfGuardError('FETCH_FAILED', `Upstream fetch failed: ${message}`, 502);
    }

    const hopDurationMs = Math.round(performance.now() - hopStart);
    const { map: headerMap, raw: rawHeaders } = headersToObject(response.headers);

    if (REDIRECT_STATUSES.has(response.status)) {
      const location = response.headers.get('location');
      await response.body?.cancel();

      redirects.push({
        url: parsedUrl.toString(),
        status: response.status,
        location,
        durationMs: hopDurationMs,
        headers: headerMap,
      });

      if (!location) {
        return {
          initialUrl,
          finalUrl: parsedUrl.toString(),
          status: response.status,
          statusText: response.statusText,
          headers: headerMap,
          rawHeaders,
          bodyText: '',
          bodyBytes: 0,
          redirects,
          totalDurationMs: Math.round(performance.now() - overallStart),
          resolvedIps: lastResolvedIps,
        };
      }

      if (hop >= maxRedirects) {
        throw new SsrfGuardError(
          'TOO_MANY_REDIRECTS',
          `Exceeded maximum redirect limit of ${maxRedirects} hops.`,
          400,
        );
      }

      let nextUrl: string;
      try {
        nextUrl = new URL(location, parsedUrl).toString();
      } catch {
        throw new SsrfGuardError('INVALID_URL', `Invalid redirect Location header: "${location}".`, 400);
      }

      currentUrlStr = nextUrl;
      continue;
    }

    const { text: bodyText, byteLength: bodyBytes } =
      method === 'HEAD' ? { text: '', byteLength: 0 } : await readBodyWithByteLimit(response, maxBytes);

    return {
      initialUrl,
      finalUrl: parsedUrl.toString(),
      status: response.status,
      statusText: response.statusText,
      headers: headerMap,
      rawHeaders,
      bodyText,
      bodyBytes,
      redirects,
      totalDurationMs: Math.round(performance.now() - overallStart),
      resolvedIps: lastResolvedIps,
    };
  }

  throw new SsrfGuardError('TOO_MANY_REDIRECTS', `Exceeded maximum redirect limit of ${maxRedirects} hops.`, 400);
}
