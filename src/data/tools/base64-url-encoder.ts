import type { ToolDefinition } from './types';

export const base64UrlEncoderTool: ToolDefinition = {
  slug: 'base64-url-encoder',
  title: 'Base64 & URL Encoder / Decoder',
  shortName: 'Base64 & URL',
  category: 'Developer',
  executionMode: 'Browser Local',
  tagline: 'Encode or decode Base64 and URLs, and break down query strings into a table.',
  description: 'Local browser encoder and decoder for UTF-8 Base64, Base64URL, percent-encoding, and URL query parameter inspection.',
  readingTimeMinutes: 6,
  tags: ['base64', 'url-encode', 'utf8', 'query-string'],
  lastReviewed: '2026-12-19',
  guideTitle: 'UTF-8 Base64, Base64URL, and Percent-Encoding Reference',
  guideSeoTitle: 'Base64, Base64URL & URL Encoding Guide',
  guideDescription: 'Learn how UTF-8 Base64 differs from Base64URL, when to use encodeURIComponent vs encodeURI, and how to avoid double-encoding bugs.',
  guideHtml: `
<h2>How Base64 Encoding Works Under the Hood</h2>
<p>Base64 converts arbitrary binary data into a safe subset of 64 printable ASCII characters: uppercase letters (<code>A-Z</code>), lowercase letters (<code>a-z</code>), digits (<code>0-9</code>), plus (<code>+</code>), and slash (<code>/</code>), with <code>=</code> used for trailing padding. It groups input bytes into 24-bit chunks (three bytes) and maps each chunk onto four 6-bit characters. Because every 3 bytes become 4 characters, Base64 increases payload size by roughly 33 percent.</p>
<p>A frequent bug in browser JavaScript is passing non-ASCII text directly to <code>window.btoa()</code>, which expects Latin-1 byte values (0–255) and throws a <code>DOMException</code> on multi-byte UTF-8 characters such as accented letters, CJK scripts, or symbols. This utility always encodes strings with <code>TextEncoder</code> to UTF-8 bytes first and decodes back with <code>TextDecoder</code>, so multi-byte text round-trips reliably without corruption.</p>

<h2>Standard Base64 vs Base64URL (RFC 4648 Section 5)</h2>
<p>Standard Base64 contains <code>+</code>, <code>/</code>, and <code>=</code>, all of which carry special meaning inside URLs, filenames, and query strings. A <code>+</code> in a query parameter can be interpreted as a space by form decoders, while <code>/</code> splits URL path segments. Base64URL solves this by swapping <code>+</code> for <code>-</code>, <code>/</code> for <code>_</code>, and stripping optional <code>=</code> padding. JWT headers, payloads, OAuth PKCE code challenges, and WebAuthn credentials all mandate Base64URL.</p>

<table>
  <thead>
    <tr>
      <th>Encoding</th>
      <th>Special Characters</th>
      <th>Padding</th>
      <th>Best Use Case</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Standard Base64</td>
      <td><code>+</code> and <code>/</code></td>
      <td><code>=</code> required</td>
      <td>Email attachments, HTTP Basic Auth headers, data URIs</td>
    </tr>
    <tr>
      <td>Base64URL</td>
      <td><code>-</code> and <code>_</code></td>
      <td>Usually omitted</td>
      <td>JWTs, OAuth state/PKCE, URL query parameters, filenames</td>
    </tr>
    <tr>
      <td><code>encodeURIComponent</code></td>
      <td>Percent-encodes reserved chars</td>
      <td>None</td>
      <td>Individual query parameter keys and values</td>
    </tr>
    <tr>
      <td><code>encodeURI</code></td>
      <td>Preserves <code>:/?#[]@!$&amp;'()*+,;=</code></td>
      <td>None</td>
      <td>Encoding spaces and Unicode in an already-structured URL</td>
    </tr>
  </tbody>
</table>

<h2>encodeURIComponent vs encodeURI</h2>
<p>Choosing the wrong JavaScript URL helper is one of the most common causes of broken redirect links and malformed webhooks. <code>encodeURI()</code> leaves structural delimiters untouched, which keeps <code>https://example.com/path?a=1</code> valid as a URL. However, if you pass a redirect URL as a query parameter value without encoding its <code>?</code>, <code>&amp;</code>, and <code>=</code> characters, the outer server splits the inner parameters incorrectly.</p>
<p>Use <code>encodeURIComponent()</code> whenever inserting arbitrary user text or nested URLs into a query parameter value or path segment. Reserve <code>encodeURI()</code> strictly for complete URLs whose delimiters must stay active.</p>

<pre><code>// UTF-8 safe Base64URL helper using standard Web APIs
export function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
}

// Building query strings safely without manual concatenation
const url = new URL('https://api.example.com/search');
url.searchParams.set('q', 'json &amp; base64');
url.searchParams.set('redirect', 'https://benchrix.com/tools?tab=url');
console.log(url.toString());</code></pre>

<h2>Security Reminder: Encoding Is Not Encryption</h2>
<p>Base64 provides zero confidentiality. Anyone who intercepts a Base64 string (such as a JWT payload, HTTP Basic Auth header, or webhook token) can decode it immediately without a secret key. Never treat Base64 encoding as obfuscation or protection for passwords, API keys, or personally identifiable information. Always combine transport encryption (HTTPS/TLS) and real cryptographic signatures or authenticated encryption when protecting sensitive data.</p>

<h2>Debugging Query Strings and Double-Encoding</h2>
<p>Double-encoding occurs when a value passes through two separate encoders, turning a space into <code>%20</code> and then into <code>%2520</code>. If your backend receives literal <code>%20</code> or <code>%2F</code> inside parsed route parameters, switch to the Query Parser tab above to inspect each key-value pair after a single decode pass. If percent escapes remain visible in the decoded output, one layer of your routing middleware or HTTP client is encoding the string a second time.</p>
<p>Another frequent pitfall involves the <code>+</code> sign. Under the older <code>application/x-www-form-urlencoded</code> format, <code>+</code> represents a space, whereas RFC 3986 percent-encoding treats <code>+</code> literally and uses <code>%20</code> for spaces. When passing cryptographic tokens or Base64 strings through query parameters, always percent-encode them or switch to Base64URL so a <code>+</code> is never silently turned into whitespace on the server.</p>

<h2>Practical Performance Tips</h2>
<p>For small payloads like auth headers, inline SVG icons, and API signatures, Base64 works cleanly in both browsers and edge workers. For large binary files (images, PDFs, or video streams), avoid Base64 in JSON bodies because the 33 percent size overhead increases memory usage, bandwidth cost, and garbage collection pressure. Prefer multipart uploads, presigned object-storage URLs, or streaming binary responses whenever payload sizes exceed a few hundred kilobytes.</p>

<h2>Handling Whitespace, Line Wrapping, and Padding in Base64</h2>
<p>Legacy MIME encoders wrap Base64 output at 76 characters per line by inserting carriage returns and line feeds (<code>\\r\\n</code>). While mail clients expect wrapped lines, HTTP headers, JWT parsers, and environment variable loaders typically expect a single continuous string. When decoding pasted values, this tool strips all ASCII whitespace automatically so multi-line PEM blocks and email payloads decode without manual cleanup.</p>
<p>Padding characters (<code>=</code>) ensure the total Base64 length is a multiple of four. One <code>=</code> indicates the final 24-bit group contained two input bytes, while <code>==</code> indicates a single input byte. Because Base64URL parsers routinely strip trailing padding, the decoder here restores missing <code>=</code> characters automatically before invoking <code>atob()</code>, preventing length validation errors when inspecting JWT segments or OAuth PKCE strings.</p>

<h2>Common Percent-Encoding Pitfalls in Web Apps</h2>
<ul>
  <li><strong>Encoding full query strings instead of values:</strong> Running <code>encodeURIComponent('a=1&amp;b=2')</code> escapes the <code>=</code> and <code>&amp;</code> delimiters, turning two parameters into one unreadable string. Always encode individual keys and values, or use the standard <code>URLSearchParams</code> API.</li>
  <li><strong>Mixing spaces as <code>+</code> and <code>%20</code>:</strong> Query parameters produced by HTML forms encode spaces as <code>+</code>, while path segments require <code>%20</code>. Never encode a literal <code>+</code> in a path segment expecting it to decode to a space.</li>
  <li><strong>Forgetting the fragment (<code>#hash</code>):</strong> URL fragments are strictly client-side and are never transmitted to the server inside HTTP requests. If a parameter must reach your API route, place it before the <code>#</code> character in the query string.</li>
  <li><strong>Unvalidated redirect parameters:</strong> When accepting a URL-encoded <code>next</code> or <code>redirect</code> query parameter, always decode it once and verify that it resolves to an allowed same-origin path before redirecting users to prevent open-redirect vulnerabilities.</li>
</ul>

<h2>Quick Reference: Reserved URI Characters</h2>
<p>Under RFC 3986, reserved characters carry structural roles in URLs: <code>: / ? # [ ] @ ! $ &amp; ' ( ) * + , ; =</code>. Unreserved characters (letters, digits, hyphen <code>-</code>, period <code>.</code>, underscore <code>_</code>, and tilde <code>~</code>) never require percent-encoding. Consistent encoding across clients, API gateways, and reverse proxies keeps cache keys normalized, avoids duplicate SEO URLs, and ensures signature verification checks compute identical canonical strings across every language runtime.</p>
`,
  overview:
    'This encoder and decoder handles UTF-8 text safely for standard Base64, URL-safe Base64URL, percent-encoding, and query parameter inspection. Built-in JavaScript helpers like btoa and atob throw errors on multi-byte characters such as accented letters or CJK scripts, so this tool converts input through UTF-8 byte arrays first. Everything executes inside your browser tab using standard Web APIs with zero network uploads, making it safe for debugging auth headers, callback URLs, webhook payloads, and encoded query strings during development.',
  quickSteps: [
    'Paste plain text, a Base64/Base64URL token segment, or a percent-encoded URL into the input box.',
    'Choose whether to encode or decode using standard Base64, URL-safe Base64URL, or URL component encoding.',
    'Review the live output and decoded query parameters to catch double-encoding or missing padding issues.',
    'Copy the formatted result directly into your terminal, API client, or test fixture.',
  ],
  faqs: [
    {
      question: 'Why does btoa() fail on some characters in JavaScript?',
      answer: 'The native btoa() function only accepts single-byte Latin-1 characters (U+0000 to U+00FF). This tool encodes strings into UTF-8 bytes with TextEncoder before Base64 conversion so international text works cleanly.',
    },
    {
      question: 'When should I check the URL-safe Base64 option?',
      answer: 'Enable URL-safe Base64 whenever placing the encoded string inside a URL path, query parameter, cookie value, filename, or JWT segment where +, /, and = can be misinterpreted.',
    },
    {
      question: 'Is Base64 encoding secure for hiding secrets or passwords?',
      answer: 'No. Base64 is completely reversible without any key and offers zero security. Use HTTPS for transport and strong encryption or hashing (such as Argon2id or SHA-256 HMAC) when protecting sensitive data.',
    },
    {
      question: 'What is the difference between encodeURIComponent and encodeURI?',
      answer: 'encodeURI keeps URL delimiters like :, /, ?, &, and = intact so a full URL stays navigable. encodeURIComponent escapes those delimiters as well, making it the right choice for query parameter values and path segments.',
    },
    {
      question: 'Why does my Base64 output grow larger than the original text?',
      answer: 'Base64 encodes every 3 bytes of input (24 bits) as 4 ASCII characters (6 bits per character), adding roughly 33 percent overhead plus up to two = padding characters.',
    },
  ],
};
