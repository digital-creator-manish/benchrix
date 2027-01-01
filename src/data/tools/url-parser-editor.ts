import type { ToolDefinition } from './types';

export const urlParserEditorTool: ToolDefinition = {
  slug: 'url-parser-editor',
  title: 'URL Parser & Query Parameter Editor',
  shortName: 'URL Editor',
  category: 'Developer',
  executionMode: 'Browser Local',
  tagline: 'Inspect, edit, sort, and clean URL components and query parameters with live encoding preview.',
  description: 'Parse and edit URLs in your browser with duplicate query key support, RFC 3986 vs + space encoding, tracking cleanup, and safety hints.',
  readingTimeMinutes: 5,
  tags: ['url', 'query', 'http', 'utm'],
  lastReviewed: '2026-12-25',
  guideTitle: 'Anatomy of a URL: Parsing, Encoding, Duplicate Keys, and Query Hygiene',
  guideSeoTitle: 'URL Parsing, Encoding & Query Guide',
  guideDescription: 'Inspect WHATWG URL parts, preserve duplicate query keys, choose between + and %20 encoding, and spot risky or bloated links.',
  guideHtml: `
<h2>What a URL Parser and Query Editor Helps You Do</h2>
<p>Debugging long API requests, OAuth redirect URLs, signed download links, or marketing URLs packed with tracking parameters is error-prone when done manually inside a single-line address bar. Missing an ampersand, double-encoding a percent sign, or accidentally dropping a duplicate query key can break pagination, signature verification, or redirect allowlists.</p>
<p>This editor splits any valid URL into its standard WHATWG components (protocol, hostname, port, pathname, query parameters, and hash fragment) and displays every query parameter in an editable table. As you modify any field, add or delete parameters, sort keys alphabetically, or strip analytics parameters, the rebuilt URL updates immediately right in your browser with zero server calls.</p>

<h2>URL Encoding Modes Compared</h2>
<table>
  <thead>
    <tr>
      <th>Encoding Mode</th>
      <th>Space Encoding</th>
      <th>Characters Escaped</th>
      <th>Best Used For</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>URLSearchParams</code> (<code>application/x-www-form-urlencoded</code>)</td>
      <td><code>+</code></td>
      <td>Spaces as <code>+</code>; reserved chars percent-encoded</td>
      <td>Standard HTML forms, browser query APIs, typical REST APIs</td>
    </tr>
    <tr>
      <td>RFC 3986 (<code>encodeURIComponent</code> strict)</td>
      <td><code>%20</code></td>
      <td>Spaces as <code>%20</code>, plus <code>!</code>, <code>'</code>, <code>(</code>, <code>)</code>, <code>*</code></td>
      <td>OAuth 1.0/AWS SigV4 canonical queries, signed URLs, strict proxies</td>
    </tr>
  </tbody>
</table>

<h2>Standard URL Parsing with the WHATWG URL API</h2>
<p>Modern browsers and edge runtimes share the standard WHATWG <code>URL</code> and <code>URLSearchParams</code> APIs. Unlike naive string splitting on <code>?</code> and <code>&amp;</code>, the standard parser handles IPv6 hostnames, default port normalization, percent-decoding, duplicate query keys, and fragment ordering accurately:</p>
<pre><code>const url = new URL('https://api.example.com:8443/v2/orders?tag=eu&amp;tag=priority&amp;q=blue+widgets#results');

console.log(url.origin);   // https://api.example.com:8443
console.log(url.pathname); // /v2/orders
console.log(url.hash);     // #results

// Preserves duplicate keys in original order
const tags = url.searchParams.getAll('tag');
console.log(tags); // ['eu', 'priority']

// Safe iteration over every key-value pair
for (const [key, value] of url.searchParams.entries()) {
  console.log({ key, value });
}</code></pre>
<p>Notice why using <code>searchParams.entries()</code> matters: converting query parameters directly into a plain JavaScript object (<code>Object.fromEntries(url.searchParams)</code>) silently overwrites earlier duplicate keys, keeping only the last occurrence of <code>tag</code>. Editing parameters as an ordered list preserves multi-value filters like <code>?tag=eu&amp;tag=priority</code> faithfully.</p>

<h2>Key URL Components Explained</h2>
<ul>
  <li><strong>Protocol (scheme):</strong> Defines how the resource is fetched, such as <code>https:</code> or <code>http:</code>. Using plain <code>http:</code> on a public host exposes query tokens and cookies in transit.</li>
  <li><strong>Hostname and Port:</strong> The domain or IP address serving the request plus an optional port override. Standard ports (<code>80</code> for HTTP, <code>443</code> for HTTPS) are omitted automatically by the browser URL serializer.</li>
  <li><strong>Pathname:</strong> Identifies the resource route on the host. Path segments are case-sensitive on most Linux servers and CDNs, whereas hostnames are case-insensitive.</li>
  <li><strong>Query String (search):</strong> Starts at <code>?</code> and carries key-value pairs separated by <code>&amp;</code>. Order can matter for HMAC request signing and CDN cache keys.</li>
  <li><strong>Hash (fragment):</strong> Starts at <code>#</code> and stays strictly client-side. Browsers never send the hash fragment to the server in an HTTP request.</li>
</ul>

<h2>Common URL Bugs and Security Warnings</h2>
<h3>1. Double-Encoding Query Values</h3>
<p>Passing an already encoded string such as <code>hello%20world</code> through <code>encodeURIComponent</code> turns it into <code>hello%2520world</code>. This editor decodes parameter values into the table so you edit the logical value (<code>hello world</code>) and only encode once when rebuilding the final URL.</p>

<h3>2. Embedded Credentials in URLs</h3>
<p>URLs of the form <code>https://user:pass@example.com</code> leak secrets into browser history, proxy access logs, screenshot previews, and ticket systems. Use Authorization headers or short-lived signed tokens instead, and check the warning banner whenever credentials appear in a pasted link.</p>

<h3>3. Non-Canonical Query Ordering Hurting Cache Hit Rates</h3>
<p>CDNs and edge caches often treat <code>/items?a=1&amp;b=2</code> and <code>/items?b=2&amp;a=1</code> as separate cache keys unless query sorting is enabled. Using <strong>Sort A-Z</strong> helps generate canonical links, compare signed URLs deterministically, and keep documentation examples clean.</p>

<h3>4. Tracking Parameters Polluting Shared Links</h3>
<p>Links copied from newsletters, social platforms, or search ads often carry <code>utm_source</code>, <code>utm_medium</code>, <code>utm_campaign</code>, <code>fbclid</code>, <code>gclid</code>, or <code>msclkid</code> parameters. Clicking <strong>Strip Tracking</strong> removes common analytics identifiers in one click while keeping functional parameters such as pagination cursors, tabs, or filter IDs intact.</p>

<h3>5. Very Long Query Strings Exceeding Proxy Limits</h3>
<p>While RFC 9110 does not set a strict maximum URL length, many CDNs, load balancers, and older browsers impose practical limits around 2,000 to 8,192 bytes. If your API payload approaches 2,000 characters in a GET query string, consider switching to a POST request with a JSON body instead.</p>

<h2>Debugging OAuth Callbacks, Webhooks, and Signed URLs</h2>
<p>Real-world integration bugs frequently hide inside query strings rather than request bodies. When an OAuth provider rejects a <code>redirect_uri</code> mismatch, compare the exact scheme, hostname, port, trailing slash, and parameter order against your registered allowlist. Even a single encoded slash (<code>%2F</code> vs <code>/</code>) or uppercase percent escape (<code>%3a</code> vs <code>%3A</code>) can fail strict string comparisons.</p>
<p>For presigned object storage URLs (such as S3 or R2 signatures), never edit or re-sort query parameters after signing—changing parameter order or flipping <code>%20</code> to <code>+</code> invalidates the cryptographic HMAC signature immediately. Use this editor to inspect the signed parameters cleanly, and test modified queries against a fresh signature generated by your backend.</p>

<h2>Rebuilding Query Strings Safely in TypeScript</h2>
<p>When writing helper functions that append or update query parameters without clobbering existing duplicate keys, clone the <code>URL</code> instance and operate through <code>URLSearchParams</code> instead of concatenating strings with template literals:</p>
<pre><code>export function updateSearchParams(
  rawUrl: string,
  updates: Array&lt;[string, string]&gt;,
  removeKeys: string[] = [],
): string {
  const url = new URL(rawUrl);
  for (const key of removeKeys) {
    url.searchParams.delete(key);
  }
  for (const [key, value] of updates) {
    url.searchParams.append(key, value);
  }
  return url.toString();
}</code></pre>
<p>Using the standard <code>URL</code> constructor handles edge cases automatically: adding <code>?</code> only when parameters exist, preserving the <code>#hash</code> fragment after the query string, and avoiding stray <code>&amp;&amp;</code> delimiters when deleting the first or middle parameter.</p>

<h2>Related Workflows</h2>
<p>When you need raw string encoding or decoding outside a full URL structure (for example, escaping a single webhook parameter or converting binary data to URL-safe Base64), open the <a href="/tools/base64-url-encoder">Base64 &amp; URL Encoder / Decoder</a>. If a URL contains a JWT token in a query parameter or OAuth hash fragment, copy the token into the <a href="/tools/jwt-decoder-verifier">JWT Decoder &amp; Verifier</a> to inspect its claims and expiration timestamp locally. For comparing two long signed URLs side by side, paste both into the <a href="/tools/diff-checker">Text Diff Checker</a>.</p>

<h2>Checklist Before Sharing or Signing a URL</h2>
<ul>
  <li>Confirm the scheme is <code>https://</code> for any non-local host and verify no username or password is embedded in the authority component.</li>
  <li>Check whether the receiving API expects <code>+</code> or <code>%20</code> for spaces, especially when computing HMAC or SigV4 signatures.</li>
  <li>Strip unnecessary <code>utm_*</code> and click-ID parameters before pasting links into documentation, emails, or canonical tags.</li>
  <li>Remember that anything after <code>#</code> never reaches your backend server unless client-side JavaScript reads <code>window.location.hash</code>.</li>
</ul>
`,
  overview:
    'Break long API requests, OAuth redirect callbacks, signed download URLs, and campaign links into editable scheme, host, path, query parameter, and fragment parts. Unlike naive string splitters, this parser preserves duplicate query keys, supports choosing between RFC 3986 percent-encoding and plus-sign spaces, strips common tracking parameters in one click, and flags potentially risky URL patterns. Everything stays in your browser tab so signed tokens and internal hostnames never leave your device.',
  quickSteps: [
    'Paste any full URL into the input field to parse its origin, path, hash, and query parameters into structured rows.',
    'Add, edit, reorder, duplicate, or remove query parameters without risking broken ampersands or encoding.',
    'Toggle space encoding mode (RFC 3986 %20 vs +) or click the cleanup action to strip tracking parameters.',
    'Copy the rebuilt canonical URL directly into your browser, redirect config, or curl command.',
  ],
  faqs: [
    {
      question: 'Does this URL parser preserve duplicate query parameters?',
      answer: 'Yes. Parameters are stored as an ordered array rather than a plain object, so repeated keys like ?tag=eu&tag=priority stay intact in their original order.',
    },
    {
      question: 'What is the difference between URLSearchParams (+) and RFC 3986 (%20) encoding?',
      answer: 'URLSearchParams uses application/x-www-form-urlencoded rules, encoding spaces as +. RFC 3986 mode encodes spaces as %20 and also escapes !, \', (, ), and *, which stricter APIs and request signers expect.',
    },
    {
      question: 'What does Strip Tracking remove?',
      answer: 'It removes common analytics and ad click parameters including utm_* keys, fbclid, gclid, gclsrc, dclid, msclkid, mc_cid, mc_eid, and ref_src while leaving functional query parameters untouched.',
    },
    {
      question: 'Why does the browser require a scheme like https:// to parse a URL?',
      answer: 'The standard WHATWG URL constructor requires an explicit scheme to resolve the hostname, default port, and path unambiguously. Add https:// or http:// if your input omits it.',
    },
    {
      question: 'Are pasted URLs with tokens or credentials sent anywhere?',
      answer: 'No. Parsing, editing, warning checks, and URL reconstruction all run strictly inside your browser tab with zero network requests.',
    },
  ],
};
