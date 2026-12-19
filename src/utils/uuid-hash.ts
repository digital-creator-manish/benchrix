export function generateUuids(count = 1, uppercase = false): string[] {
  const safeCount = Math.min(Math.max(Math.floor(count), 1), 100);
  const out: string[] = [];
  for (let i = 0; i < safeCount; i++) {
    const id = crypto.randomUUID();
    out.push(uppercase ? id.toUpperCase() : id);
  }
  return out;
}

export interface PasswordOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  symbols: boolean;
}

export interface PasswordResult {
  password: string;
  entropyBits: number;
  strength: 'weak' | 'fair' | 'strong' | 'very-strong';
}

const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const NUMS = '0123456789';
const SYMS = '!@#$%^&*()-_=+[]{}|;:,.<>?';

export function generatePassword(options: PasswordOptions): PasswordResult {
  const length = Math.min(Math.max(Math.floor(options.length), 6), 128);
  let charset = '';
  if (options.uppercase) charset += UPPER;
  if (options.lowercase) charset += LOWER;
  if (options.numbers) charset += NUMS;
  if (options.symbols) charset += SYMS;

  if (!charset) {
    charset = LOWER + NUMS;
  }

  // Rejection sampling to avoid modulo bias
  const limit = 256 - (256 % charset.length);
  const chars: string[] = [];
  while (chars.length < length) {
    const buf = new Uint8Array(Math.max(length * 2, 32));
    crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length && chars.length < length; i++) {
      const byte = buf[i]!;
      if (byte < limit) {
        chars.push(charset[byte % charset.length]!);
      }
    }
  }

  const entropyBits = Math.round(length * Math.log2(charset.length));
  const strength: PasswordResult['strength'] =
    entropyBits >= 96 ? 'very-strong' : entropyBits >= 64 ? 'strong' : entropyBits >= 45 ? 'fair' : 'weak';

  return {
    password: chars.join(''),
    entropyBits,
    strength,
  };
}

export type HashAlgorithm = 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512';

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i]!.toString(16).padStart(2, '0');
  }
  return hex;
}

export async function computeHash(input: string, algorithm: HashAlgorithm = 'SHA-256'): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest(algorithm, data);
  return bytesToHex(new Uint8Array(digest));
}

export async function computeHmac(
  input: string,
  secret: string,
  algorithm: HashAlgorithm = 'SHA-256',
): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: algorithm },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(input));
  return bytesToHex(new Uint8Array(sig));
}
