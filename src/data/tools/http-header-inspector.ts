import type { ToolDefinition } from './types';

export const httpHeaderInspectorTool: ToolDefinition = {
  slug: 'http-header-inspector',
  title: 'HTTP Header & Security Posture Inspector',
  shortName: 'HTTP Header Inspector',
  category: 'Network & Security',
  executionMode: 'Hybrid Edge API',
  tagline: 'Trace HTTP redirect chains with hop latencies and audit Strict-Transport-Security, Content-Security-Policy, CORS, and framing security headers.',
  description: 'Inspect HTTP response headers, trace up to 5 redirect hops with latency metrics, parse CSP directives, verify HSTS, and audit CORS and caching posture securely.',
  readingTimeMinutes: 9,
  tags: ['HTTP', 'CSP', 'HSTS', 'CORS', 'Security Headers', 'Redirects'],
  lastReviewed: '2026-12-13',
  guideTitle: 'HTTP Redirect Mechanics, Security Header Defense-in-Depth, and CSP Policy Architecture',
  guideHtml: `
<h2>How HTTP Redirect Tracing and Response Header Evaluation Work</h2>
<p>Every browser navigation and API request begins with an HTTP request/response exchange governed by RFC 9110 (HTTP Semantics). When a client requests an unnormalized URL—such as <code>http://example.com</code> instead of <code>https://www.example.com/</code>—the origin or CDN edge responds with a 3xx status code and a <code>Location</code> header. Browsers normally follow these redirects automatically, obscuring intermediate hops, plaintext HTTP exposures, latency penalties, and mismatched caching headers from casual inspection.</p>

<p>Tracing redirects manually with <code>redirect: 'manual'</code> reveals each discrete hop: the HTTP status code (<code>301 Moved Permanently</code>, <code>302 Found</code>, <code>307 Temporary Redirect</code>, or <code>308 Permanent Redirect</code>), per-hop network round-trip latency, intermediate <code>Set-Cookie</code> or <code>Strict-Transport-Security</code> headers, and the final canonical destination. Crucially, RFC 6797 prohibits browsers from honoring <code>Strict-Transport-Security</code> headers delivered over plain HTTP; HSTS is only persisted by user agents when received over an authenticated TLS connection.</p>

<h3>Anatomy of Critical Browser Security Headers</h3>
<p>Modern web security relies on layered HTTP response headers that constrain how browsers execute scripts, frame documents, leak referrers, and access hardware APIs:</p>

<ul>
  <li><strong>Strict-Transport-Security (HSTS):</strong> Instructs browsers to rewrite all future <code>http://</code> requests for the host (and optionally subdomains via <code>includeSubDomains</code>) to <code>https://</code> internally before any packet leaves the device. A minimum <code>max-age=31536000</code> (one year) is required for HSTS preload eligibility.</li>
  <li><strong>Content-Security-Policy (CSP):</strong> Controls resource origins via directives such as <code>default-src</code>, <code>script-src</code>, <code>style-src</code>, <code>connect-src</code>, <code>object-src</code>, and <code>frame-ancestors</code>. Replacing <code>'unsafe-inline'</code> with cryptographic nonces (<code>'nonce-&lt;random&gt;'</code>) or SHA-256 hashes alongside <code>'strict-dynamic'</code> eliminates most DOM-based and reflected XSS vectors.</li>
  <li><strong>X-Content-Type-Options:</strong> Setting <code>nosniff</code> disables browser MIME-type sniffing on scripts and stylesheets, preventing user-uploaded text or JSON payloads from executing as JavaScript if served with an imprecise <code>Content-Type</code>.</li>
  <li><strong>X-Frame-Options and CSP <code>frame-ancestors</code>:</strong> Mitigates clickjacking by denying cross-origin framing (<code>DENY</code> or <code>SAMEORIGIN</code>, superseded by <code>frame-ancestors 'none'</code> or <code>frame-ancestors 'self'</code> in modern CSP).</li>
  <li><strong>Referrer-Policy:</strong> Prevents sensitive URL path tokens or query parameters from leaking in the <code>Referer</code> header when users navigate to third-party origins. <code>strict-origin-when-cross-origin</code> transmits only the origin on cross-origin HTTPS navigations.</li>
  <li><strong>Permissions-Policy:</strong> Explicitly disables unused browser capabilities such as <code>camera=()</code>, <code>microphone=()</code>, <code>geolocation=()</code>, and <code>payment=()</code> so compromised third-party widgets cannot silently request sensor privileges.</li>
</ul>

<h2>Production Edge Middleware for Security Headers</h2>
<p>Whether running on Cloudflare Workers, Astro SSR, or a Node.js reverse proxy, security headers should be applied centrally in response middleware rather than duplicated across individual routes. The TypeScript middleware helper below attaches hardened headers while supporting per-request CSP nonces.</p>

<pre><code class="language-typescript">export function applySecurityHeaders(response: Response, nonce?: string): Response {
  const headers = new Headers(response.headers);
  const scriptSrc = nonce
    ? \`'self' 'nonce-\${nonce}' 'strict-dynamic'\`
    : \`'self'\`;

  headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  headers.set(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      \`script-src \${scriptSrc}\`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https:",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      'upgrade-insecure-requests',
    ].join('; '),
  );
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
</code></pre>

<p>For Nginx reverse proxies fronting Node.js or containerized services, remember that adding <code>add_header</code> inside a nested <code>location</code> block silently drops all <code>add_header</code> directives inherited from the parent <code>server</code> block. Always include <code>always</code> so error responses (4xx/5xx) also carry security and CORS headers:</p>

<pre><code class="language-nginx">add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
</code></pre>

<h2>Security &amp; Caching Header Reference Matrix</h2>
<table>
  <thead>
    <tr>
      <th>Header</th>
      <th>Recommended Value</th>
      <th>Threat / Bug Mitigated</th>
      <th>Common Misconfiguration</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>Strict-Transport-Security</code></td>
      <td><code>max-age=31536000; includeSubDomains; preload</code></td>
      <td>SSL stripping and downgrade MITM</td>
      <td>Sending HSTS over HTTP or setting <code>max-age=0</code> accidentally</td>
    </tr>
    <tr>
      <td><code>Content-Security-Policy</code></td>
      <td>Nonce-based <code>script-src</code>, <code>object-src 'none'</code></td>
      <td>Cross-Site Scripting (XSS) and data exfiltration</td>
      <td>Leaving <code>'unsafe-inline'</code> or <code>https:</code> wildcard in <code>script-src</code></td>
    </tr>
    <tr>
      <td><code>X-Content-Type-Options</code></td>
      <td><code>nosniff</code></td>
      <td>MIME-confusion script execution</td>
      <td>Omitted on CDN static buckets and user-download endpoints</td>
    </tr>
    <tr>
      <td><code>Access-Control-Allow-Origin</code></td>
      <td>Exact allowlisted origin + <code>Vary: Origin</code></td>
      <td>Cross-origin credentialed data theft</td>
      <td>Reflecting arbitrary request <code>Origin</code> with <code>Allow-Credentials: true</code></td>
    </tr>
    <tr>
      <td><code>Cache-Control</code></td>
      <td><code>public, max-age=0, s-maxage=3600</code> (CDN)</td>
      <td>Stale HTML or private session cache poisoning</td>
      <td>Caching authenticated responses with <code>public</code> without <code>Vary</code></td>
    </tr>
  </tbody>
</table>

<h2>Real-World Edge Cases and Pitfalls</h2>
<ul>
  <li><strong>Multi-Hop Redirect Latency Tax:</strong> Chaining <code>http://domain.com</code> -&gt; <code>https://domain.com</code> -&gt; <code>https://www.domain.com/</code> -&gt; <code>https://www.domain.com/en/</code> adds three sequential TLS/HTTP round trips before the browser can even begin downloading CSS or HTML. Collapse canonicalization into a single edge redirect wherever possible.</li>
  <li><strong>CORS Reflection Vulnerabilities:</strong> Echoing the incoming <code>Origin</code> header directly into <code>Access-Control-Allow-Origin</code> while setting <code>Access-Control-Allow-Credentials: true</code> allows any malicious website to read authenticated API responses via <code>fetch(..., { credentials: 'include' })</code>. Always compare against an exact allowlist and emit <code>Vary: Origin</code> so CDNs do not serve one origin's CORS header to another.</li>
  <li><strong>301/302 Method Rewriting vs. 307/308:</strong> Legacy <code>301</code> and <code>302</code> redirects often cause clients to rewrite <code>POST</code> requests into <code>GET</code> on the redirected hop, silently dropping request bodies. Use <code>307</code> or <code>308</code> for API endpoints that must preserve HTTP method and payload.</li>
  <li><strong>Duplicate Security Headers:</strong> When both an origin application and an upstream CDN or load balancer inject <code>Content-Security-Policy</code>, browsers enforce the <em>intersection</em> (strictest subset) of both policies—frequently breaking legitimate scripts when two slightly different policies conflict.</li>
</ul>

<h2>Production Header Debugging Workflow</h2>
<p>To diagnose broken embeds, blocked scripts, or unexpected cache hits, inspect headers in four steps: first, trace every redirect hop from the unencrypted apex URL to verify HTTPS upgrade happens in at most one hop; second, review <code>Content-Security-Policy</code> directive-by-directive for <code>'unsafe-inline'</code> or missing <code>frame-ancestors</code>; third, confirm <code>Cache-Control</code> and <code>Vary</code> headers on dynamic routes emit <code>no-store</code> or <code>private</code> whenever cookies or authorization headers are read; fourth, verify CORS responses never pair wildcard origins with credentials.</p>

<h3>CORS Preflight Mechanics and Edge Cache Interaction</h3>
<p>Non-simple cross-origin requests—including any <code>fetch</code> carrying <code>Authorization</code>, custom <code>X-*</code> headers, or <code>Content-Type: application/json</code>—trigger a browser <code>OPTIONS</code> preflight request before the actual method executes. The browser inspects <code>Access-Control-Allow-Origin</code>, <code>Access-Control-Allow-Methods</code>, and <code>Access-Control-Allow-Headers</code> on the <code>OPTIONS</code> response, caching the preflight permission for up to <code>Access-Control-Max-Age</code> seconds (capped at 7,200 seconds in Chromium and 86,400 seconds in Firefox).</p>
<p>A common edge-caching incident occurs when a CDN caches a <code>204 No Content</code> preflight response without including <code>Origin</code> and <code>Access-Control-Request-Headers</code> in the cache key via <code>Vary</code>. If origin A triggers a cached preflight response and origin B subsequently queries the same endpoint, the CDN returns origin A's <code>Access-Control-Allow-Origin</code> header, causing browser CORS checks to fail intermittently depending on which edge PoP was warmed first. Setting <code>Vary: Origin, Access-Control-Request-Method, Access-Control-Request-Headers</code> eliminates cross-origin cache poisoning while preserving edge preflight offloading.</p>

<h3>Understanding HSTS Preloading and Rollback Constraints</h3>
<p>Submitting a domain to the browser HSTS preload list embeds the domain directly into Chromium, Firefox, and Safari source trees, forcing HTTPS even on a user's very first visit before any network packet is sent. Before submitting <code>preload</code>, verify that every subdomain—including legacy internal dashboards, staging hosts, and marketing microsites—serves valid TLS certificates, because removing a domain from preload lists takes months of browser release cycles.</p>
`,
  faqs: [
    {
      question: 'Why does HSTS fail if sent on an HTTP 301 redirect response?',
      answer:
        'RFC 6797 explicitly requires browsers to ignore Strict-Transport-Security headers received over insecure HTTP connections, because an active network attacker could forge or strip headers prior to TLS handshake. HSTS must be present on the HTTPS destination response.',
    },
    {
      question: 'Should I use X-Frame-Options or CSP frame-ancestors?',
      answer:
        'Use CSP frame-ancestors as the primary control because it supports multiple allowed origins and takes precedence in all modern browsers. You may optionally retain X-Frame-Options: DENY or SAMEORIGIN for legacy client compatibility.',
    },
    {
      question: 'What is the security risk of Vary: Origin omission in CORS?',
      answer:
        'If a shared CDN caches an API response with Access-Control-Allow-Origin: https://app.example.com without Vary: Origin, a subsequent request from https://admin.example.com can receive the cached header for app.example.com and fail browser CORS validation.',
    },
    {
      question: 'Why does having two Content-Security-Policy headers break scripts?',
      answer:
        'Per the W3C CSP specification, when multiple CSP headers are present on one response, the browser enforces every policy independently. A resource is allowed only if it satisfies all policies simultaneously, so a permissive app policy cannot override a stricter proxy policy.',
    },
    {
      question: 'How many HTTP redirects should a canonical URL trigger?',
      answer:
        'At most one redirect hop from any non-canonical variant (such as HTTP or apex/www mismatch) directly to the final canonical HTTPS URL. Multi-hop chains add measurable Time-to-First-Byte latency and consume crawl budget.',
    },
  ],
};
