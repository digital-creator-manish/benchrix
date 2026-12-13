import { siteConfig } from '../config/site';
import { isBlockedHostname, isBlockedIp, SsrfGuardError } from './ssrf-guard';

export interface DnsRecordItem {
  name: string;
  type: string;
  ttl: number;
  data: string;
}

export interface SpfMechanism {
  raw: string;
  qualifier: '+' | '-' | '~' | '?';
  mechanism: string;
  value: string;
  dnsLookups: number;
}

export interface SpfAnalysis {
  found: boolean;
  rawRecord: string | null;
  allPolicy: string | null;
  directLookupCount: number;
  recursiveLookupCount: number;
  status: 'pass' | 'warn' | 'fail';
  warnings: string[];
  mechanisms: SpfMechanism[];
}

export interface DmarcTag {
  tag: string;
  value: string;
  description: string;
}

export interface DmarcAnalysis {
  found: boolean;
  rawRecord: string | null;
  policy: string | null;
  subdomainPolicy: string | null;
  pct: number | null;
  adkim: string | null;
  aspf: string | null;
  rua: string[];
  ruf: string[];
  status: 'pass' | 'warn' | 'fail';
  diagnostics: Array<{ level: 'pass' | 'warn' | 'fail'; message: string }>;
  tags: DmarcTag[];
}

export interface DnsLookupResult {
  domain: string;
  dkimSelector: string | null;
  records: {
    A: DnsRecordItem[];
    AAAA: DnsRecordItem[];
    MX: DnsRecordItem[];
    TXT: DnsRecordItem[];
    NS: DnsRecordItem[];
    CAA: DnsRecordItem[];
    DMARC: DnsRecordItem[];
    DKIM: DnsRecordItem[];
  };
  spf: SpfAnalysis;
  dmarc: DmarcAnalysis;
}

const DNS_TYPE_CODES: Record<string, number> = {
  A: 1,
  NS: 2,
  CNAME: 5,
  MX: 15,
  TXT: 16,
  AAAA: 28,
  CAA: 257,
};

export function normalizeDomainInput(raw: string): string {
  if (typeof raw !== 'string') {
    throw new SsrfGuardError('INVALID_URL', 'Domain must be a non-empty string.', 400);
  }
  let candidate = raw.trim().toLowerCase();
  if (!candidate) {
    throw new SsrfGuardError('INVALID_URL', 'Domain name is required.', 400);
  }

  // Strip scheme/path if a user pasted a full URL
  if (candidate.includes('://')) {
    try {
      candidate = new URL(candidate).hostname.toLowerCase();
    } catch {
      throw new SsrfGuardError('INVALID_URL', 'Malformed domain or URL.', 400);
    }
  } else {
    candidate = candidate.split('/')[0]?.split('?')[0]?.split(':')[0] ?? '';
  }

  candidate = candidate.replace(/\.+$/, '');
  if (!candidate || candidate.length > 253) {
    throw new SsrfGuardError('INVALID_URL', 'Domain length must be between 1 and 253 characters.', 400);
  }

  if (isBlockedHostname(candidate) || isBlockedIp(candidate)) {
    // Allow public domain names; isBlockedIp returns true for non-IP hostnames so check IP pattern explicitly
    if (
      isBlockedHostname(candidate) ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(candidate) ||
      candidate.includes(':')
    ) {
      throw new SsrfGuardError('BLOCKED_HOST', `Domain "${candidate}" is restricted.`, 403);
    }
  }

  const labels = candidate.split('.');
  if (labels.length < 2) {
    throw new SsrfGuardError('INVALID_URL', 'Please enter a valid fully-qualified domain name (e.g., example.com).', 400);
  }

  const labelPattern = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  for (const label of labels) {
    if (!labelPattern.test(label)) {
      throw new SsrfGuardError('INVALID_URL', `Invalid DNS label "${label}" in domain "${candidate}".`, 400);
    }
  }

  return candidate;
}

export function normalizeDkimSelector(raw?: string): string | null {
  if (!raw || !raw.trim()) return null;
  const clean = raw.trim().toLowerCase().replace(/\.+$/, '');
  if (!/^[a-z0-9](?:[a-z0-9._-]{0,61}[a-z0-9])?$/.test(clean)) {
    throw new SsrfGuardError('INVALID_URL', 'DKIM selector contains invalid characters.', 400);
  }
  return clean;
}

function unquoteTxtData(raw: string): string {
  // Cloudflare DoH wraps TXT chunks in quotes e.g. "\"v=spf1 \" \"include:_spf.google.com ~all\""
  const chunks = raw.match(/"((?:\\.|[^"\\])*)"/g);
  if (!chunks) return raw.replace(/^"|"$/g, '');
  return chunks.map((c) => c.slice(1, -1).replace(/\\"/g, '"')).join('');
}

const DNS_LOOKUP_MECHANISMS = new Set(['include', 'a', 'mx', 'ptr', 'exists', 'redirect']);

export function parseSpfRecord(rawSpf: string | null, recursiveIncludes = 0): SpfAnalysis {
  if (!rawSpf) {
    return {
      found: false,
      rawRecord: null,
      allPolicy: null,
      directLookupCount: 0,
      recursiveLookupCount: 0,
      status: 'fail',
      warnings: ['No v=spf1 TXT record found at apex domain.'],
      mechanisms: [],
    };
  }

  const tokens = rawSpf.trim().split(/\s+/);
  const mechanisms: SpfMechanism[] = [];
  let directLookups = 0;
  let allPolicy: string | null = null;
  const warnings: string[] = [];

  for (const token of tokens) {
    if (!token || token.toLowerCase() === 'v=spf1') continue;

    let qualifier: '+' | '-' | '~' | '?' = '+';
    let body = token;
    if (/^[+\-~?]/.test(token)) {
      qualifier = token[0] as '+' | '-' | '~' | '?';
      body = token.slice(1);
    }

    const eqIdx = body.indexOf('=');
    const colonIdx = body.indexOf(':');
    let mech = body.toLowerCase();
    let value = '';

    if (eqIdx > 0 && (colonIdx === -1 || eqIdx < colonIdx)) {
      mech = body.slice(0, eqIdx).toLowerCase();
      value = body.slice(eqIdx + 1);
    } else if (colonIdx > 0) {
      mech = body.slice(0, colonIdx).toLowerCase();
      value = body.slice(colonIdx + 1);
    } else if (mech.includes('/')) {
      const slashIdx = mech.indexOf('/');
      value = mech.slice(slashIdx);
      mech = mech.slice(0, slashIdx);
    }

    const dnsLookups = DNS_LOOKUP_MECHANISMS.has(mech) ? 1 : 0;
    directLookups += dnsLookups;

    if (mech === 'all') {
      allPolicy = `${qualifier}all`;
    }
    if (mech === 'ptr') {
      warnings.push('Deprecated "ptr" mechanism detected; RFC 7208 recommends avoiding ptr due to slow reverse DNS.');
    }
    if (mech === 'all' && qualifier === '+') {
      warnings.push('Permissive "+all" mechanism allows any IP on the internet to pass SPF.');
    }

    mechanisms.push({
      raw: token,
      qualifier,
      mechanism: mech,
      value,
      dnsLookups,
    });
  }

  const recursiveLookupCount = directLookups + recursiveIncludes;
  if (recursiveLookupCount > 10) {
    warnings.push(
      `SPF requires ${recursiveLookupCount} DNS lookups, exceeding the RFC 7208 hard limit of 10 (causes PermError).`,
    );
  } else if (recursiveLookupCount >= 8) {
    warnings.push(
      `SPF uses ${recursiveLookupCount} of 10 allowed DNS lookups; consider flattening includes before adding senders.`,
    );
  }

  if (!allPolicy && !mechanisms.some((m) => m.mechanism === 'redirect')) {
    warnings.push('SPF record lacks an explicit "all" qualifier (-all or ~all) or "redirect=" modifier.');
  }

  let status: 'pass' | 'warn' | 'fail' = 'pass';
  if (recursiveLookupCount > 10 || allPolicy === '+all') {
    status = 'fail';
  } else if (warnings.length > 0 || allPolicy === '?all' || !allPolicy) {
    status = 'warn';
  }

  return {
    found: true,
    rawRecord: rawSpf,
    allPolicy,
    directLookupCount: directLookups,
    recursiveLookupCount,
    status,
    warnings,
    mechanisms,
  };
}

const DMARC_TAG_DESCRIPTIONS: Record<string, string> = {
  v: 'Protocol version (must be DMARC1)',
  p: 'Policy for organizational domain (none, quarantine, reject)',
  sp: 'Policy for subdomains',
  pct: 'Percentage of failing messages subject to policy',
  adkim: 'DKIM identifier alignment mode (r = relaxed, s = strict)',
  aspf: 'SPF identifier alignment mode (r = relaxed, s = strict)',
  rua: 'Aggregate feedback reporting URI(s)',
  ruf: 'Forensic failure reporting URI(s)',
  fo: 'Failure reporting options (0, 1, d, s)',
  ri: 'Reporting interval in seconds',
};

export function parseDmarcRecord(rawDmarc: string | null): DmarcAnalysis {
  if (!rawDmarc) {
    return {
      found: false,
      rawRecord: null,
      policy: null,
      subdomainPolicy: null,
      pct: null,
      adkim: null,
      aspf: null,
      rua: [],
      ruf: [],
      status: 'fail',
      diagnostics: [{ level: 'fail', message: 'No _dmarc TXT record published.' }],
      tags: [],
    };
  }

  const parts = rawDmarc
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean);

  const tags: DmarcTag[] = [];
  const tagMap = new Map<string, string>();

  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const tag = part.slice(0, eq).trim().toLowerCase();
    const value = part.slice(eq + 1).trim();
    tagMap.set(tag, value);
    tags.push({
      tag,
      value,
      description: DMARC_TAG_DESCRIPTIONS[tag] ?? 'Custom or extended DMARC tag',
    });
  }

  const version = tagMap.get('v') ?? null;
  const policy = tagMap.get('p')?.toLowerCase() ?? null;
  const subdomainPolicy = tagMap.get('sp')?.toLowerCase() ?? null;
  const pctRaw = tagMap.get('pct');
  const pct = pctRaw !== undefined && /^\d+$/.test(pctRaw) ? Number(pctRaw) : null;
  const adkim = tagMap.get('adkim')?.toLowerCase() ?? 'r (default)';
  const aspf = tagMap.get('aspf')?.toLowerCase() ?? 'r (default)';
  const rua = (tagMap.get('rua') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const ruf = (tagMap.get('ruf') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const diagnostics: Array<{ level: 'pass' | 'warn' | 'fail'; message: string }> = [];

  if (version !== 'DMARC1') {
    diagnostics.push({ level: 'fail', message: 'Missing or invalid v=DMARC1 version tag.' });
  } else {
    diagnostics.push({ level: 'pass', message: 'Valid v=DMARC1 header tag present.' });
  }

  if (!policy || !['none', 'quarantine', 'reject'].includes(policy)) {
    diagnostics.push({ level: 'fail', message: 'Missing or invalid p= policy tag.' });
  } else if (policy === 'none') {
    diagnostics.push({
      level: 'warn',
      message: 'Policy p=none is monitoring-only and does not quarantine or reject spoofed mail.',
    });
  } else {
    diagnostics.push({
      level: 'pass',
      message: `Enforcing policy p=${policy} active.`,
    });
  }

  if (pct !== null && pct < 100) {
    diagnostics.push({
      level: 'warn',
      message: `pct=${pct} applies DMARC enforcement to only ${pct}% of failing messages.`,
    });
  }

  if (rua.length === 0) {
    diagnostics.push({
      level: 'warn',
      message: 'No rua= aggregate reporting URI configured; visibility into spoofing is disabled.',
    });
  } else {
    diagnostics.push({
      level: 'pass',
      message: `Aggregate reporting configured (${rua.length} URI).`,
    });
  }

  const hasFail = diagnostics.some((d) => d.level === 'fail');
  const hasWarn = diagnostics.some((d) => d.level === 'warn');
  const status: 'pass' | 'warn' | 'fail' = hasFail ? 'fail' : hasWarn ? 'warn' : 'pass';

  return {
    found: true,
    rawRecord: rawDmarc,
    policy,
    subdomainPolicy,
    pct,
    adkim,
    aspf,
    rua,
    ruf,
    status,
    diagnostics,
    tags,
  };
}

export type DohQueryFn = (name: string, type: string) => Promise<DnsRecordItem[]>;

export async function queryCloudflareDoh(
  name: string,
  type: string,
  fetchImpl: typeof fetch = fetch,
): Promise<DnsRecordItem[]> {
  const url = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}`;
  const res = await fetchImpl(url, {
    method: 'GET',
    headers: {
      Accept: 'application/dns-json',
      'User-Agent': siteConfig.userAgent,
    },
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) {
    throw new SsrfGuardError('DNS_FAILURE', `Cloudflare DoH returned HTTP ${res.status} for ${name} ${type}.`, 502);
  }
  const payload = (await res.json()) as {
    Answer?: Array<{ name?: string; type?: number; TTL?: number; data?: string }>;
  };
  if (!Array.isArray(payload.Answer)) return [];

  const expectedCode = DNS_TYPE_CODES[type];
  return payload.Answer
    .filter((a) => (!expectedCode || a.type === expectedCode) && typeof a.data === 'string')
    .map((a) => ({
      name: a.name ?? name,
      type,
      ttl: typeof a.TTL === 'number' ? a.TTL : 0,
      data: type === 'TXT' ? unquoteTxtData(a.data!) : a.data!,
    }));
}

async function countNestedSpfLookups(
  mechanisms: SpfMechanism[],
  queryFn: DohQueryFn,
  visited: Set<string>,
  depth: number,
): Promise<number> {
  if (depth > 4) return 0;
  let total = 0;
  for (const m of mechanisms) {
    if ((m.mechanism === 'include' || m.mechanism === 'redirect') && m.value) {
      const target = m.value.toLowerCase().replace(/\.+$/, '');
      if (!target || visited.has(target) || visited.size >= 15) continue;
      visited.add(target);
      try {
        const txtRecords = await queryFn(target, 'TXT');
        const spfRec = txtRecords.find((r) => r.data.toLowerCase().startsWith('v=spf1'));
        if (spfRec) {
          const parsed = parseSpfRecord(spfRec.data);
          total += parsed.directLookupCount;
          total += await countNestedSpfLookups(parsed.mechanisms, queryFn, visited, depth + 1);
        }
      } catch {
        // Ignore transient nested include lookup failures while preserving parent count
      }
    }
  }
  return total;
}

export async function inspectDomainDnsAndEmailAuth(
  rawDomain: string,
  rawSelector?: string,
  queryFn: DohQueryFn = (name, type) => queryCloudflareDoh(name, type),
): Promise<DnsLookupResult> {
  const domain = normalizeDomainInput(rawDomain);
  const dkimSelector = normalizeDkimSelector(rawSelector);

  const [aRecs, aaaaRecs, mxRecs, txtRecs, nsRecs, caaRecs, dmarcRecs, dkimRecs] = await Promise.all([
    queryFn(domain, 'A'),
    queryFn(domain, 'AAAA'),
    queryFn(domain, 'MX'),
    queryFn(domain, 'TXT'),
    queryFn(domain, 'NS'),
    queryFn(domain, 'CAA'),
    queryFn(`_dmarc.${domain}`, 'TXT'),
    dkimSelector ? queryFn(`${dkimSelector}._domainkey.${domain}`, 'TXT') : Promise.resolve([]),
  ]);

  const spfRecord = txtRecs.find((r) => r.data.toLowerCase().startsWith('v=spf1'))?.data ?? null;
  const initialSpf = parseSpfRecord(spfRecord);
  const nestedCount = initialSpf.found
    ? await countNestedSpfLookups(initialSpf.mechanisms, queryFn, new Set([domain]), 1)
    : 0;
  const spf = parseSpfRecord(spfRecord, nestedCount);

  const dmarcRecord = dmarcRecs.find((r) => r.data.toLowerCase().startsWith('v=dmarc1'))?.data ?? null;
  const dmarc = parseDmarcRecord(dmarcRecord);

  return {
    domain,
    dkimSelector,
    records: {
      A: aRecs,
      AAAA: aaaaRecs,
      MX: mxRecs,
      TXT: txtRecs,
      NS: nsRecs,
      CAA: caaRecs,
      DMARC: dmarcRecs,
      DKIM: dkimRecs,
    },
    spf,
    dmarc,
  };
}
