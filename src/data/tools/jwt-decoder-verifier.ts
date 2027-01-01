import type { ToolDefinition } from './types';

export const jwtDecoderVerifierTool: ToolDefinition = {
  slug: 'jwt-decoder-verifier',
  title: 'JWT Decoder & Verifier',
  shortName: 'JWT Decoder & Verifier',
  category: 'Security',
  executionMode: 'Hybrid Edge API',
  tagline: 'Paste a JWT to read its header, claims, expiry time, and check its signature.',
  description: 'Decode JWT headers and claims locally in your browser and verify RS256 or ES256 signatures with PEM keys or public JWKS endpoints.',
  readingTimeMinutes: 9,
  tags: ['JWT', 'JWS', 'JWKS', 'RS256', 'ES256', 'Web Crypto', 'OAuth2'],
  lastReviewed: '2026-12-13',
  guideTitle: 'JSON Web Signature Internals, Web Crypto Verification, and JWKS Key Rotation Security',
  guideSeoTitle: 'JWT Signing, Web Crypto & JWKS Guide',
  guideDescription: 'Understand JWS segments, verify RS256 and ES256 signatures via Web Crypto, and handle JWKS key rotation without algorithm flaws.',
  guideHtml: `
<h2>Inside JSON Web Token (JWS) Structure and Encoding</h2>
<p>A signed JSON Web Token (RFC 7519 / RFC 7515 JWS Compact Serialization) consists of three Base64URL-encoded segments separated by ASCII periods: <code>header.payload.signature</code>. Unlike standard Base64, Base64URL replaces <code>+</code> with <code>-</code>, replaces <code>/</code> with <code>_</code>, and omits trailing <code>=</code> padding bytes so tokens remain safe inside HTTP Authorization headers and URL query parameters without percent-encoding.</p>

<p>Keep in mind that Base64URL encoding provides <strong>zero confidentiality</strong>. Anyone with a JWS token can decode the header and payload JSON in milliseconds. Signed JWTs guarantee integrity and authenticity (proving the claims came from the signing key holder and were not altered), not secrecy. When payloads contain sensitive PII or internal secrets, use encrypted JWE (RFC 7516) or opaque reference tokens.</p>

<h3>Asymmetric Verification: RS256 vs. ES256</h3>
<p>Asymmetric JWT algorithms allow an identity provider (IdP) to sign tokens with a private key while downstream microservices verify tokens using only a public key distributed via PEM configuration or a public JSON Web Key Set (<code>/.well-known/jwks.json</code>):</p>

<ul>
  <li><strong>RS256 (RSASSA-PKCS1-v1_5 with SHA-256):</strong> Computes the SHA-256 digest of the ASCII signing input <code>base64url(header) + "." + base64url(payload)</code> and verifies the RSA signature using the issuer's RSA modulus (<code>n</code>) and public exponent (<code>e</code>). Standard 2048-bit RSA signatures are 256 bytes long.</li>
  <li><strong>ES256 (ECDSA over P-256 with SHA-256):</strong> Uses elliptic curve cryptography on NIST P-256 (<code>secp256r1</code>). RFC 7515 specifies raw 64-byte IEEE P1363 <code>(r || s)</code> concatenation rather than ASN.1 DER encoding, which matches the Web Crypto API <code>crypto.subtle.verify</code> format natively. That makes ES256 faster to verify and 4x smaller on the wire (64 bytes vs. 256 bytes).</li>
</ul>

<h2>Production Stateless JWT Verification in TypeScript</h2>
<p>Production verifiers must never trust the <code>alg</code> or <code>jku</code> headers inside an untrusted token blindly. Always enforce an explicit algorithm allowlist, pin the expected issuer (<code>iss</code>) and audience (<code>aud</code>), validate temporal claims (<code>exp</code>, <code>nbf</code>) with bounded clock skew, and resolve signing keys strictly from a trusted JWKS URI matched by <code>kid</code>.</p>

<pre><code class="language-typescript">export interface VerifiedClaims {
  sub: string;
  iss: string;
  aud: string | string[];
  exp: number;
  nbf?: number;
}

export async function verifyJwtClaimsAndKey(
  token: string,
  jwk: JsonWebKey,
  expectedIssuer: string,
  expectedAudience: string,
): Promise&lt;VerifiedClaims&gt; {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Invalid JWT format');
  const [hB64, pB64, sB64] = parts as [string, string, string];

  const decodeJson = (b64: string) =&gt;
    JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) =&gt; c.charCodeAt(0))));

  const header = decodeJson(hB64) as { alg?: string };
  if (header.alg !== 'ES256' &amp;&amp; header.alg !== 'RS256') {
    throw new Error(\`Disallowed JWT algorithm: \${header.alg}\`);
  }

  const algo =
    header.alg === 'ES256'
      ? { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' }
      : { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };

  const key = await crypto.subtle.importKey('jwk', jwk, algo, false, ['verify']);
  const sig = Uint8Array.from(atob(sB64.replace(/-/g, '+').replace(/_/g, '/')), (c) =&gt; c.charCodeAt(0));
  const ok = await crypto.subtle.verify(algo, key, sig, new TextEncoder().encode(\`\${hB64}.\${pB64}\`));
  if (!ok) throw new Error('Invalid cryptographic signature');

  const claims = decodeJson(pB64) as VerifiedClaims;
  const now = Math.floor(Date.now() / 1000);
  if (claims.iss !== expectedIssuer) throw new Error('Issuer mismatch');
  const audList = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audList.includes(expectedAudience)) throw new Error('Audience mismatch');
  if (typeof claims.exp !== 'number' || now &gt;= claims.exp + 30) throw new Error('Token expired');
  if (typeof claims.nbf === 'number' &amp;&amp; now + 30 &lt; claims.nbf) throw new Error('Token not yet valid');

  return claims;
}
</code></pre>

<h2>Signing Algorithm Comparison</h2>
<table>
  <thead>
    <tr>
      <th>Algorithm</th>
      <th>Key Type</th>
      <th>Signature Size</th>
      <th>Verification Speed</th>
      <th>Key Distribution Model</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>HS256</code></td>
      <td>Symmetric HMAC-SHA256 secret</td>
      <td>32 bytes</td>
      <td>Fastest</td>
      <td>Shared secret across all verifiers (harder blast-radius isolation)</td>
    </tr>
    <tr>
      <td><code>RS256</code></td>
      <td>Asymmetric RSA (2048+ bit)</td>
      <td>256 bytes</td>
      <td>Fast verify, slower sign</td>
      <td>Public key via PEM or JWKS; private key isolated to IdP</td>
    </tr>
    <tr>
      <td><code>ES256</code></td>
      <td>Asymmetric ECDSA P-256</td>
      <td>64 bytes</td>
      <td>Fast sign and verify</td>
      <td>Compact public key via PEM or JWKS; ideal for edge workers</td>
    </tr>
    <tr>
      <td><code>EdDSA</code></td>
      <td>Asymmetric Ed25519</td>
      <td>64 bytes</td>
      <td>Very fast</td>
      <td>Public key via OKP JWK; growing runtime support</td>
    </tr>
  </tbody>
</table>

<h2>Real-World Security Pitfalls and Edge Cases</h2>
<ul>
  <li><strong>Algorithm Confusion (<code>alg: none</code> and RS256-&gt;HS256):</strong> Historical JWT libraries trusted the token's own <code>alg</code> header. If a verifier accepted <code>alg: "none"</code> or allowed a token with <code>alg: "HS256"</code> to be verified using the server's public RSA PEM string as an HMAC secret, attackers could forge arbitrary admin tokens. Always pin expected algorithms before inspecting the header.</li>
  <li><strong>Header Injection via <code>jku</code> / <code>x5u</code> / <code>kid</code> Path Traversal:</strong> Never fetch JWKS URLs directly from the token's <code>jku</code> header, which opens critical SSRF and rogue-key injection flaws. Only fetch JWKS from pre-configured trusted issuer origins, and never pass <code>kid</code> into filesystem paths or SQL queries unvalidated.</li>
  <li><strong>DER vs. IEEE P1363 ECDSA Signatures:</strong> OpenSSL CLI commands such as <code>openssl dgst -sha256 -sign</code> output ASN.1 DER signatures (~70–72 bytes), whereas JWS ES256 and Web Crypto require fixed 64-byte raw <code>r || s</code> signatures. Converting between formats incorrectly is the top cause of false signature rejections in ES256 integrations.</li>
  <li><strong>JWKS Key Rotation Caching Races:</strong> When an IdP rotates signing keys, edge workers caching JWKS for 1 hour will temporarily miss the new <code>kid</code>. Implement a bounded cache-bust on unknown <code>kid</code> (at most once per 60 seconds to prevent cache-miss DoS attacks).</li>
</ul>

<h2>Debugging Signature Verification Failures</h2>
<p>When a valid-looking token fails verification, inspect five items sequentially: confirm the token was not truncated or re-encoded with standard Base64 padding; verify <code>header.alg</code> matches the key algorithm (<code>RS256</code> vs <code>ES256</code>); check <code>header.kid</code> exists inside the issuer's active <code>/.well-known/jwks.json</code>; verify system clock skew against <code>iat</code>, <code>nbf</code>, and <code>exp</code>; and confirm the PEM public key uses SPKI format (<code>BEGIN PUBLIC KEY</code>) rather than PKCS#1 (<code>BEGIN RSA PUBLIC KEY</code>).</p>

<h3>Token Revocation and Short-Lived Access Token Architecture</h3>
<p>Stateless JWT verification intentionally avoids database lookups on every API request, which means a compromised access token remains cryptographically valid until its <code>exp</code> timestamp expires. Production systems bound this exposure window by keeping access token lifetimes short (5 to 15 minutes) while backing long-lived user sessions with opaque, revocable refresh tokens stored server-side. For immediate emergency revocation (such as password resets, account lockouts, or compromised OAuth clients), APIs can maintain a small, edge-replicated revocation bloom filter or Redis timestamp map keyed by user <code>sub</code> and token <code>iat</code>, rejecting any token issued prior to the user's latest security revocation epoch.</p>
`,
  overview:
    'Inspect JWT headers and payload claims locally in your browser without exposing access tokens or ID tokens to third-party servers. When you want to go beyond decoding, paste a public PEM key to verify RS256 or ES256 signatures completely client-side via Web Crypto, or explicitly enter a public JWKS URL to fetch keys through our stateless edge endpoint (/api/verify-jwks) with strict SSRF guards. Token payloads are never logged or stored.',
  quickSteps: [
    'Paste a JWT compact token (header.payload.signature) to decode its claims and check standard timestamps immediately.',
    'Review algorithm (alg), issuer (iss), audience (aud), and expiration (exp) fields in the decoded panels.',
    'Optionally provide a public PEM key for local verification or a public JWKS URL to validate RS256/ES256 signatures.',
    'Remember to enforce issuer, audience, and allowed-algorithm checks in your backend middleware as well.',
  ],
  faqs: [
    {
      question: 'Does decoding a JWT in the browser send my token to a server?',
      answer:
        'No. Header decoding, payload parsing, timestamp formatting, and PEM public-key verification via crypto.subtle execute entirely in your browser memory. Network requests occur only if you explicitly submit a remote JWKS URL to fetch public keys via the edge proxy.',
    },
    {
      question: 'Why must production services reject alg=none and pin allowed algorithms?',
      answer:
        'Accepting alg=none lets attackers strip signatures completely, while failing to pin asymmetric algorithms allows algorithm-confusion attacks where an attacker switches alg to HS256 and signs with the publicly known RSA key.',
    },
    {
      question: 'Why is ES256 preferred over RS256 for edge workers and mobile APIs?',
      answer:
        'ES256 over P-256 produces 64-byte signatures instead of 256-byte RSA-2048 signatures, shrinking every HTTP Authorization header by roughly 250 Base64URL characters while providing equivalent 128-bit cryptographic security and faster key generation.',
    },
    {
      question: 'How should microservices handle JWKS key rotation without downtime?',
      answer:
        'Identity providers publish both old and new public keys in /.well-known/jwks.json during a rotation overlap window. Verifiers should cache the JWKS response by Cache-Control and trigger a rate-limited background refresh when an incoming JWT presents an unrecognized kid.',
    },
    {
      question: 'What is the difference between BEGIN PUBLIC KEY and BEGIN RSA PUBLIC KEY?',
      answer:
        'BEGIN PUBLIC KEY is the standard X.509 SubjectPublicKeyInfo (SPKI) ASN.1 wrapper supported directly by Web Crypto crypto.subtle.importKey("spki", ...). BEGIN RSA PUBLIC KEY is legacy PKCS#1 format lacking the algorithm identifier header.',
    },
  ],
};
