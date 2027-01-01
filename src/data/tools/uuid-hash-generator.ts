import type { ToolDefinition } from './types';

export const uuidHashGeneratorTool: ToolDefinition = {
  slug: 'uuid-hash-generator',
  title: 'UUID, Password & Hash Generator',
  shortName: 'UUID & Hash',
  category: 'Security',
  executionMode: 'Browser Local',
  tagline: 'Create random UUIDs, strong passwords, and SHA or HMAC hashes.',
  description: 'Client-side cryptographic generator for UUID v4 identifiers, unbiased random passwords, SHA-256/SHA-512 digests, and HMAC signatures using browser Web Crypto.',
  readingTimeMinutes: 6,
  tags: ['uuid', 'password', 'sha256', 'hmac'],
  lastReviewed: '2026-12-19',
  guideTitle: 'Secure Random Generation, UUIDs, and Cryptographic Hashing',
  guideSeoTitle: 'UUIDs, CSPRNG & Hashing Guide',
  guideDescription: 'Why Math.random() fails for secrets, how Web Crypto powers UUID v4 and unbiased passwords, and when to use SHA-256 or HMAC.',
  guideHtml: `
<h2>Why Browser Web Crypto Matters</h2>
<p><code>Math.random()</code> is a fast pseudo-random number generator designed for simulations and animations—not security. Its outputs are predictable once enough internal state is observed, making it completely unsafe for session tokens, API keys, password resets, or cryptographic identifiers. Every generator on this page uses the standardized Web Crypto API (<code>crypto.randomUUID()</code>, <code>crypto.getRandomValues()</code>, and <code>crypto.subtle</code>), backed directly by the operating system's cryptographically secure random number generator (CSPRNG).</p>
<p>All UUIDs, passwords, hashes, and HMAC signatures are computed strictly in local browser memory. Nothing is sent over the network, stored in cookies, or logged on a server.</p>

<h2>Avoiding Modulo Bias in Password Generation</h2>
<p>A common flaw in naive random password generators is writing <code>charset[randomByte % charset.length]</code>. Because 256 is rarely evenly divisible by the character set size (for example, 26 letters or 88 mixed symbols), lower-index characters appear slightly more often than higher-index characters. This utility uses rejection sampling: any random byte above the largest multiple of <code>charset.length</code> under 256 is discarded and redrawn, guaranteeing a uniform distribution across every selected character class.</p>

<h2>Cryptographic Tools Compared</h2>
<table>
  <thead>
    <tr>
      <th>Output Type</th>
      <th>Entropy / Size</th>
      <th>Reversible?</th>
      <th>Primary Use Case</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>UUID v4</td>
      <td>122 random bits (36 chars)</td>
      <td>No (identifier)</td>
      <td>Database primary keys, trace IDs, idempotency keys</td>
    </tr>
    <tr>
      <td>Random Password (20 chars)</td>
      <td>~120–130 bits (mixed charset)</td>
      <td>No (secret)</td>
      <td>User credentials, service tokens, staging secrets</td>
    </tr>
    <tr>
      <td>SHA-256 Digest</td>
      <td>256 bits (64 hex chars)</td>
      <td>One-way hash</td>
      <td>File checksums, content addressing, integrity checks</td>
    </tr>
    <tr>
      <td>SHA-512 Digest</td>
      <td>512 bits (128 hex chars)</td>
      <td>One-way hash</td>
      <td>High-margin integrity verification, legacy specs</td>
    </tr>
    <tr>
      <td>HMAC-SHA256</td>
      <td>256 bits + secret key</td>
      <td>One-way MAC</td>
      <td>Webhook signing, API request authentication</td>
    </tr>
  </tbody>
</table>

<h2>When to Use UUID v4 vs Sequential IDs</h2>
<p>UUID v4 values are ideal when multiple clients or microservices must generate unique identifiers independently without coordinating with a central database. With 122 bits of randomness, accidental collision probability is effectively zero across billions of records. However, because random UUIDs scatter inserts across B-tree index pages, very high-write relational tables can experience more index fragmentation than sequential IDs (such as bigserial integers or time-ordered UUID v7).</p>

<pre><code>// Verifying an HMAC-SHA256 webhook signature using Web Crypto
export async function signWebhook(payload: string, secret: string): Promise&lt;string&gt; {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  return Array.from(new Uint8Array(sig))
    .map((b) =&gt; b.toString(16).padStart(2, '0'))
    .join('');
}</code></pre>

<h2>Hashing vs Password Storage</h2>
<p>Fast cryptographic hashes such as SHA-256 and SHA-512 are designed to process gigabytes per second on modern CPUs and GPUs. That speed is perfect for verifying webhook signatures, file downloads, or cache keys—but it makes raw SHA hashes unsafe for storing user passwords directly. For password storage, always use a slow, memory-hard key derivation function such as Argon2id, scrypt, or bcrypt with a unique per-user salt.</p>

<h2>Entropy Guidelines for Strong Credentials</h2>
<ul>
  <li><strong>Under 45 bits:</strong> Vulnerable to offline brute-force attacks. Avoid for anything sensitive.</li>
  <li><strong>45–63 bits:</strong> Acceptable only with strict server-side rate limiting.</li>
  <li><strong>64–95 bits:</strong> Strong for most interactive user passwords when stored with a modern KDF.</li>
  <li><strong>96+ bits:</strong> Recommended for API keys, webhook secrets, signing keys, and automated service credentials.</li>
</ul>

<h2>Verifying Webhook Payloads with HMAC</h2>
<p>To test an incoming webhook signature locally, switch to the Hash / HMAC tab, choose <code>SHA-256</code>, paste your webhook signing secret into the optional HMAC Secret field, and paste the exact raw request body into Input Text. Re-formatting or re-serializing JSON before computing the HMAC will invalidate the signature because even a single added space changes the resulting digest completely. In production code, compare computed and received signatures using a constant-time comparison function to avoid timing side-channel leaks.</p>
<p>If you need to inspect or decode signed JSON Web Tokens rather than raw HMAC digests, open the <a href="/tools/jwt-decoder-verifier">JWT Decoder &amp; Verifier</a> to inspect header claims, expiration timestamps, and cryptographic signatures directly in the browser.</p>

<h2>UUID Format Anatomy (RFC 9562)</h2>
<p>A standard canonical UUID consists of 32 hexadecimal digits arranged in five hyphen-separated groups following the <code>8-4-4-4-12</code> pattern (36 characters total). In a version 4 UUID generated by <code>crypto.randomUUID()</code>, six bits are fixed by the specification: four bits identify version <code>4</code> at the start of the third group, and two bits identify the RFC variant (<code>8</code>, <code>9</code>, <code>a</code>, or <code>b</code>) at the start of the fourth group. The remaining 122 bits are purely random.</p>
<p>Because the canonical format is case-insensitive, database engines and API servers should normalize UUIDs consistently—lowercase is the universal convention across PostgreSQL, JSON APIs, and OpenAPI specifications, though legacy Windows and COM tooling occasionally expects uppercase strings. Toggle the Uppercase checkbox in the UUID tab whenever integrating with systems that enforce uppercase formatting.</p>

<h2>Choosing the Right Hash Algorithm</h2>
<ul>
  <li><strong>SHA-256:</strong> The default standard for modern checksums, TLS certificates, Git transitions, Docker image digests, and HMAC webhook signing. Fast, widely supported in hardware, and collision-resistant.</li>
  <li><strong>SHA-384 and SHA-512:</strong> Longer digests from the same SHA-2 family. On 64-bit CPUs, SHA-512 is often faster than SHA-256 while providing double the digest length for higher security margins.</li>
  <li><strong>SHA-1:</strong> Cryptographically broken for collision resistance since 2017. Keep it strictly for reading legacy checksums or third-party integrations that have not yet migrated to SHA-256.</li>
</ul>

<h2>Practical Tips for Managing Generated Secrets</h2>
<p>After generating a strong password, API token, or HMAC signing secret, store it immediately in a dedicated secrets manager or password vault rather than pasting it into chat threads, issue trackers, or committed <code>.env</code> files. Use distinct random secrets for development, staging, and production environments so a compromise in one environment never exposes another. When rotating webhook signing secrets, support dual-secret verification during a short grace window so in-flight deliveries signed with the previous key succeed until all senders update their configuration.</p>
<p>For automated service credentials and bearer tokens, length matters far more than exotic punctuation. A 32-character alphanumeric secret provides roughly 190 bits of entropy while avoiding shell-escaping headaches inside URLs, YAML files, and CI environment variables. Reserve symbol-heavy passwords for interactive accounts where users paste credentials directly from a password manager, and aim for at least 16 to 24 characters for critical administrative logins.</p>

<h2>Offline Verification Without Installing CLI Tools</h2>
<p>Normally engineers drop into a terminal to run <code>uuidgen</code>, <code>openssl rand</code>, or <code>shasum -a 256</code>. Having all three generators combined inside one lightweight, zero-upload browser page saves context switching while preserving identical cryptographic strength through the browser Web Crypto engine. Every calculation happens deterministically on your CPU, making it fast enough to generate batches of up to 100 UUIDs or recompute HMAC digests instantaneously as you type.</p>
`,
  overview:
    'Generate cryptographically random UUID v4 identifiers, unbiased passwords, SHA-256 or SHA-512 message digests, and HMAC signatures using the browser Web Crypto API rather than Math.random. Because every operation uses crypto.getRandomValues or crypto.subtle strictly inside your tab, generated secrets, API keys, and plaintext inputs are never transmitted over the network. Use it whenever you need quick test identifiers, checksum comparisons, or webhook HMAC verification values.',
  quickSteps: [
    'Select the mode you need: UUID v4 batch generation, random password creation, SHA hashing, or HMAC signing.',
    'Adjust output options such as count, password length, character sets, or digest algorithm.',
    'For hashes and HMACs, paste your input payload (and secret key for HMAC) to compute hex or Base64 output.',
    'Copy the generated identifier, secret, or digest straight into your environment file or verification script.',
  ],
  faqs: [
    {
      question: 'Are generated UUIDs and passwords truly random?',
      answer: 'Yes. This utility uses the browser Web Crypto API (crypto.randomUUID and crypto.getRandomValues), which draws entropy directly from the operating system CSPRNG rather than Math.random().',
    },
    {
      question: 'Should I use SHA-256 to hash user passwords in a database?',
      answer: 'No. SHA-256 is intentionally fast, which makes it easier for attackers to brute-force leaked hashes. Use Argon2id, scrypt, or bcrypt with a unique salt per user for password storage.',
    },
    {
      question: 'What is the difference between a plain hash and an HMAC?',
      answer: 'A plain hash (SHA-256) detects accidental corruption but can be recomputed by anyone. An HMAC mixes in a secret key, proving both integrity and authenticity to anyone who holds that secret.',
    },
    {
      question: 'Why does SHA-1 appear in the algorithm dropdown?',
      answer: 'SHA-1 is retained strictly for verifying legacy checksums and older integrations. Avoid SHA-1 for new security-sensitive designs and default to SHA-256 or SHA-512.',
    },
    {
      question: 'Is any generated password, secret, or input sent over the internet?',
      answer: 'Never. Every UUID, password, digest, and HMAC runs purely inside local browser memory with zero outbound requests.',
    },
  ],
};
