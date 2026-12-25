export interface UrlQueryParam {
  id: string;
  key: string;
  value: string;
}

export type QueryEncodeMode = 'standard' | 'rfc3986';

export interface EditableUrlParts {
  protocol: string;
  username: string;
  password: string;
  hostname: string;
  port: string;
  pathname: string;
  hash: string;
  params: UrlQueryParam[];
  encodeMode?: QueryEncodeMode;
}

export interface ParsedUrlState extends EditableUrlParts {
  valid: boolean;
  href: string;
  origin: string;
  search: string;
  error?: string;
  warnings: string[];
}

export interface BuiltUrlResult {
  valid: boolean;
  href: string;
  origin: string;
  search: string;
  error?: string;
  warnings: string[];
}

const TRACKING_PARAM_PREFIXES = ['utm_'];
const TRACKING_PARAM_EXACT = new Set([
  'fbclid',
  'gclid',
  'gclsrc',
  'dclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'ref_src',
]);

let nextParamCounter = 1;

export function createParamId(): string {
  return `p_${nextParamCounter++}`;
}

export function decodeSafe(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '));
  } catch {
    return value;
  }
}

export function encodeQueryString(params: UrlQueryParam[], mode: QueryEncodeMode = 'standard'): string {
  const active = params.filter((p) => p.key.length > 0 || p.value.length > 0);
  if (active.length === 0) return '';

  if (mode === 'rfc3986') {
    const enc = (str: string) =>
      encodeURIComponent(str).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
    return '?' + active.map((p) => `${enc(p.key)}=${enc(p.value)}`).join('&');
  }

  const sp = new URLSearchParams();
  for (const p of active) {
    sp.append(p.key, p.value);
  }
  return `?${sp.toString()}`;
}

export function sortQueryParams(params: UrlQueryParam[]): UrlQueryParam[] {
  return [...params].sort((a, b) => {
    const keyCmp = a.key.localeCompare(b.key);
    if (keyCmp !== 0) return keyCmp;
    return a.value.localeCompare(b.value);
  });
}

export function detectUrlWarnings(href: string, parts: EditableUrlParts): string[] {
  const warnings: string[] = [];

  if (parts.protocol === 'http:' && parts.hostname && parts.hostname !== 'localhost' && parts.hostname !== '127.0.0.1') {
    warnings.push('Uses unencrypted http:// protocol on a non-local host.');
  }

  if (parts.username || parts.password) {
    warnings.push('Contains embedded user credentials in the URL (avoid sharing URLs with passwords).');
  }

  const trackingCount = parts.params.filter((p) => {
    const k = p.key.toLowerCase();
    return TRACKING_PARAM_EXACT.has(k) || TRACKING_PARAM_PREFIXES.some((prefix) => k.startsWith(prefix));
  }).length;

  if (trackingCount > 0) {
    warnings.push(
      trackingCount === 1
        ? 'Contains 1 tracking parameter (for example utm_* or click ID).'
        : `Contains ${trackingCount} tracking parameters (for example utm_* or click IDs).`,
    );
  }

  if (href.length > 2000) {
    warnings.push(`URL length is ${href.length} characters, which exceeds common 2,000-character proxy limits.`);
  }

  return warnings;
}

export function parseEditableUrl(raw: string): ParsedUrlState {
  const empty: ParsedUrlState = {
    valid: false,
    href: '',
    origin: '',
    protocol: 'https:',
    username: '',
    password: '',
    hostname: '',
    port: '',
    pathname: '/',
    search: '',
    hash: '',
    params: [],
    warnings: [],
  };

  const trimmed = raw.trim();
  if (!trimmed) {
    return { ...empty, error: 'Enter a URL to parse and edit.' };
  }

  try {
    const url = new URL(trimmed);
    const params: UrlQueryParam[] = [];
    for (const [key, value] of url.searchParams.entries()) {
      params.push({ id: createParamId(), key, value });
    }

    const parts: EditableUrlParts = {
      protocol: url.protocol,
      username: decodeSafe(url.username),
      password: decodeSafe(url.password),
      hostname: url.hostname,
      port: url.port,
      pathname: url.pathname || '/',
      hash: url.hash,
      params,
    };

    return {
      ...parts,
      valid: true,
      href: url.href,
      origin: url.origin,
      search: url.search,
      warnings: detectUrlWarnings(url.href, parts),
    };
  } catch {
    const hint = /^[a-z0-9.-]+\.[a-z]{2,}(\/|$|\?)/i.test(trimmed)
      ? ' Include a scheme such as https:// at the beginning.'
      : '';
    return {
      ...empty,
      error: `Invalid URL format.${hint}`,
    };
  }
}

export function buildUrlFromState(parts: EditableUrlParts): BuiltUrlResult {
  const protocolRaw = parts.protocol.trim().toLowerCase();
  const protocol = protocolRaw ? (protocolRaw.endsWith(':') ? protocolRaw : `${protocolRaw}:`) : 'https:';
  const hostname = parts.hostname.trim();

  if (!hostname) {
    return {
      valid: false,
      href: '',
      origin: '',
      search: '',
      error: 'Hostname is required to build a URL.',
      warnings: [],
    };
  }

  try {
    const url = new URL(`${protocol}//${hostname}`);
    if (parts.username) url.username = parts.username;
    if (parts.password) url.password = parts.password;
    if (parts.port.trim()) {
      const portNum = Number(parts.port.trim());
      if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
        return {
          valid: false,
          href: '',
          origin: '',
          search: '',
          error: 'Port must be an integer between 1 and 65535.',
          warnings: [],
        };
      }
      url.port = String(portNum);
    }

    const path = parts.pathname.trim();
    if (path) {
      url.pathname = path.startsWith('/') ? path : `/${path}`;
    } else {
      url.pathname = '/';
    }

    const search = encodeQueryString(parts.params, parts.encodeMode ?? 'standard');
    url.search = search;

    const hash = parts.hash.trim();
    if (hash) {
      url.hash = hash.startsWith('#') ? hash : `#${hash}`;
    } else {
      url.hash = '';
    }

    const normalizedParts: EditableUrlParts = {
      ...parts,
      protocol: url.protocol,
      hostname: url.hostname,
      port: url.port,
      pathname: url.pathname,
      hash: url.hash,
    };

    return {
      valid: true,
      href: url.href,
      origin: url.origin,
      search,
      warnings: detectUrlWarnings(url.href, normalizedParts),
    };
  } catch (err) {
    return {
      valid: false,
      href: '',
      origin: '',
      search: '',
      error: err instanceof Error ? `Invalid URL component: ${err.message}` : 'Unable to build URL.',
      warnings: [],
    };
  }
}

export function stripTrackingParams(params: UrlQueryParam[]): UrlQueryParam[] {
  return params.filter((p) => {
    const k = p.key.toLowerCase();
    return !TRACKING_PARAM_EXACT.has(k) && !TRACKING_PARAM_PREFIXES.some((prefix) => k.startsWith(prefix));
  });
}
