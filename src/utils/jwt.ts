export interface JwtTimestampInfo {
  claim: 'iat' | 'exp' | 'nbf';
  unix: number;
  utcIso: string;
  localFormatted: string;
}

export interface DecodedJwt {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signatureB64Url: string;
  signingInput: string;
  alg: string;
  kid: string | null;
  timestamps: JwtTimestampInfo[];
  status: 'valid-time' | 'expired' | 'not-yet-valid' | 'no-exp';
  statusDetail: string;
}

export function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeJwt(token: string, nowSeconds = Math.floor(Date.now() / 1000)): DecodedJwt {
  const trimmed = token.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1]) {
    throw new Error('JWT must contain 3 dot-separated Base64URL segments (header.payload.signature).');
  }

  const [headerB64, payloadB64, signatureB64Url] = parts as [string, string, string];
  const decoder = new TextDecoder('utf-8', { fatal: true });

  let header: Record<string, unknown>;
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(decoder.decode(base64UrlToBytes(headerB64))) as Record<string, unknown>;
  } catch {
    throw new Error('Invalid Base64URL or JSON in JWT header.');
  }

  try {
    payload = JSON.parse(decoder.decode(base64UrlToBytes(payloadB64))) as Record<string, unknown>;
  } catch {
    throw new Error('Invalid Base64URL or JSON in JWT payload.');
  }

  if (!header || typeof header !== 'object' || Array.isArray(header)) {
    throw new Error('JWT header must be a JSON object.');
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('JWT payload must be a JSON object.');
  }

  const timestamps: JwtTimestampInfo[] = [];
  for (const claim of ['iat', 'nbf', 'exp'] as const) {
    const val = payload[claim];
    if (typeof val === 'number' && Number.isFinite(val)) {
      const d = new Date(val * 1000);
      timestamps.push({
        claim,
        unix: val,
        utcIso: d.toISOString(),
        localFormatted: d.toLocaleString(),
      });
    }
  }

  const exp = typeof payload.exp === 'number' ? payload.exp : null;
  const nbf = typeof payload.nbf === 'number' ? payload.nbf : null;

  let status: DecodedJwt['status'] = 'no-exp';
  let statusDetail = 'No "exp" claim present.';

  if (nbf !== null && nowSeconds < nbf) {
    status = 'not-yet-valid';
    statusDetail = `Token is not valid until ${new Date(nbf * 1000).toISOString()} (${nbf - nowSeconds}s remaining).`;
  } else if (exp !== null && nowSeconds >= exp) {
    status = 'expired';
    statusDetail = `Token expired ${nowSeconds - exp}s ago at ${new Date(exp * 1000).toISOString()}.`;
  } else if (exp !== null) {
    status = 'valid-time';
    statusDetail = `Token is within validity window (${exp - nowSeconds}s until expiration).`;
  }

  return {
    header,
    payload,
    signatureB64Url,
    signingInput: `${headerB64}.${payloadB64}`,
    alg: typeof header.alg === 'string' ? header.alg : 'unknown',
    kid: typeof header.kid === 'string' ? header.kid : null,
    timestamps,
    status,
    statusDetail,
  };
}

function pemToDerBytes(pem: string): ArrayBuffer {
  const cleaned = pem
    .replace(/-----BEGIN PUBLIC KEY-----/g, '')
    .replace(/-----END PUBLIC KEY-----/g, '')
    .replace(/\s+/g, '');
  if (!cleaned) {
    throw new Error('PEM public key must contain -----BEGIN PUBLIC KEY----- SPKI content.');
  }
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export async function verifyJwtWithJwk(
  token: string,
  jwk: JsonWebKey,
  subtle: SubtleCrypto = crypto.subtle,
): Promise<{ verified: boolean; alg: string; reason: string }> {
  const decoded = decodeJwt(token);
  const alg = decoded.alg;
  const signingData = toArrayBuffer(new TextEncoder().encode(decoded.signingInput));
  const signatureBytes = toArrayBuffer(base64UrlToBytes(decoded.signatureB64Url));

  if (alg === 'RS256') {
    const key = await subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const verified = await subtle.verify('RSASSA-PKCS1-v1_5', key, signatureBytes, signingData);
    return {
      verified,
      alg,
      reason: verified ? 'RS256 signature verified against JWK.' : 'RS256 signature mismatch.',
    };
  }

  if (alg === 'ES256') {
    const key = await subtle.importKey(
      'jwk',
      jwk,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
    const verified = await subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      key,
      signatureBytes,
      signingData,
    );
    return {
      verified,
      alg,
      reason: verified ? 'ES256 signature verified against JWK.' : 'ES256 signature mismatch.',
    };
  }

  return {
    verified: false,
    alg,
    reason: `Unsupported algorithm "${alg}". Only RS256 and ES256 are supported.`,
  };
}

export async function verifyJwtWithPem(
  token: string,
  pemPublicKey: string,
  subtle: SubtleCrypto = crypto.subtle,
): Promise<{ verified: boolean; alg: string; reason: string }> {
  const decoded = decodeJwt(token);
  const alg = decoded.alg;
  const der = pemToDerBytes(pemPublicKey);
  const signingData = toArrayBuffer(new TextEncoder().encode(decoded.signingInput));
  const signatureBytes = toArrayBuffer(base64UrlToBytes(decoded.signatureB64Url));

  if (alg === 'RS256') {
    const key = await subtle.importKey(
      'spki',
      der,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const verified = await subtle.verify('RSASSA-PKCS1-v1_5', key, signatureBytes, signingData);
    return {
      verified,
      alg,
      reason: verified ? 'RS256 signature verified against PEM public key.' : 'RS256 signature mismatch.',
    };
  }

  if (alg === 'ES256') {
    const key = await subtle.importKey(
      'spki',
      der,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
    const verified = await subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      key,
      signatureBytes,
      signingData,
    );
    return {
      verified,
      alg,
      reason: verified ? 'ES256 signature verified against PEM public key.' : 'ES256 signature mismatch.',
    };
  }

  return {
    verified: false,
    alg,
    reason: `Unsupported algorithm "${alg}". Only RS256 and ES256 are supported.`,
  };
}
