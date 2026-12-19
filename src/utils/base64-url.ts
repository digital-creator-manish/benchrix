export interface TransformResult {
  ok: boolean;
  output: string;
  error?: string;
}

export function encodeBase64(input: string, urlSafe = false): TransformResult {
  try {
    const bytes = new TextEncoder().encode(input);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]!);
    }
    let encoded = btoa(binary);
    if (urlSafe) {
      encoded = encoded.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }
    return { ok: true, output: encoded };
  } catch (err) {
    return { ok: false, output: '', error: err instanceof Error ? err.message : 'Encoding failed.' };
  }
}

export function decodeBase64(input: string): TransformResult {
  try {
    let normalized = input.trim().replace(/\s+/g, '');
    if (!normalized) {
      return { ok: true, output: '' };
    }
    normalized = normalized.replace(/-/g, '+').replace(/_/g, '/');
    const padLength = normalized.length % 4;
    if (padLength === 1) {
      return { ok: false, output: '', error: 'Invalid Base64 length.' };
    }
    if (padLength > 0) {
      normalized += '='.repeat(4 - padLength);
    }
    const binary = atob(normalized);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const output = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    return { ok: true, output };
  } catch {
    return { ok: false, output: '', error: 'Invalid Base64 input. Check characters and padding.' };
  }
}

export function encodeUrl(input: string, mode: 'component' | 'full' = 'component'): TransformResult {
  try {
    const output = mode === 'full' ? encodeURI(input) : encodeURIComponent(input);
    return { ok: true, output };
  } catch (err) {
    return { ok: false, output: '', error: err instanceof Error ? err.message : 'URL encoding failed.' };
  }
}

export function decodeUrl(input: string, mode: 'component' | 'full' = 'component'): TransformResult {
  try {
    const output = mode === 'full' ? decodeURI(input) : decodeURIComponent(input.replace(/\+/g, ' '));
    return { ok: true, output };
  } catch {
    return { ok: false, output: '', error: 'Malformed percent-encoding sequence in input.' };
  }
}

export interface ParsedQueryParam {
  key: string;
  value: string;
}

export interface ParsedUrlBreakdown {
  valid: boolean;
  error?: string;
  origin?: string;
  pathname?: string;
  hash?: string;
  params: ParsedQueryParam[];
}

export function parseUrlParams(input: string): ParsedUrlBreakdown {
  const trimmed = input.trim();
  if (!trimmed) {
    return { valid: true, params: [] };
  }

  try {
    const isAbsolute = /^https?:\/\//i.test(trimmed);
    const url = isAbsolute ? new URL(trimmed) : new URL(trimmed.startsWith('?') ? `https://example.com/${trimmed}` : `https://example.com/?${trimmed}`);
    const params: ParsedQueryParam[] = [];
    url.searchParams.forEach((value, key) => {
      params.push({ key, value });
    });
    return {
      valid: true,
      origin: isAbsolute ? url.origin : undefined,
      pathname: isAbsolute ? url.pathname : undefined,
      hash: url.hash || undefined,
      params,
    };
  } catch {
    return { valid: false, error: 'Enter a valid URL or query string (for example, ?a=1&b=hello).', params: [] };
  }
}
