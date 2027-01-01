import type { ToolDefinition } from './types';

export const jsonFormatterTool: ToolDefinition = {
  slug: 'json-formatter',
  title: 'JSON Formatter, Validator & Diff',
  shortName: 'JSON Formatter',
  category: 'Developer',
  executionMode: 'Browser Local',
  tagline: 'Format, minify, check for errors, sort keys, and compare two JSON snippets.',
  description: 'Client-side JSON formatter, validator, minifier, key sorter, and structural diff utility built on standard browser APIs with zero data uploads.',
  readingTimeMinutes: 6,
  tags: ['json', 'formatter', 'validator', 'diff'],
  lastReviewed: '2026-12-19',
  guideTitle: 'JSON Formatting, Validation, and Structural Diffing in Production',
  guideSeoTitle: 'JSON Validation & Structural Diff Guide',
  guideDescription: 'Fix common RFC 8259 JSON syntax errors, format payloads cleanly, and run key-order-independent structural diffs in production.',
  guideHtml: `
<h2>Why JSON Validation Matters Before Parsing</h2>
<p>JavaScript Object Notation (RFC 8259) is intentionally minimal, which makes it fast to parse and easy to read across languages, yet surprisingly unforgiving when edited by hand. A single trailing comma, unquoted property name, unescaped control character, or stray comment causes <code>JSON.parse()</code> to throw a syntax error at runtime. When payloads arrive inside webhook handlers, configuration files, or database JSONB columns, diagnosing exact failure locations quickly prevents hours of trial-and-error debugging.</p>
<p>Every formatting, validation, minification, and diff operation on this page runs strictly inside your browser using native JavaScript APIs. Sensitive API responses, customer records, and internal configuration snapshots never leave your machine.</p>

<h2>Core RFC 8259 Grammar Rules</h2>
<p>Developers moving between JavaScript object literals, JSON5, and strict JSON often hit subtle incompatibilities. Knowing the exact rules of RFC 8259 explains why valid JS objects are frequently rejected by API gateways and CLI tools:</p>
<ul>
  <li><strong>Double quotes only:</strong> Both object keys and string values must use double quotes (<code>"key"</code>). Single quotes (<code>'key'</code>) and unquoted identifiers are invalid.</li>
  <li><strong>No trailing commas:</strong> The final element in an object or array cannot be followed by a comma.</li>
  <li><strong>No comments:</strong> Neither <code>//</code> line comments nor <code>/* */</code> block comments are permitted in standard JSON.</li>
  <li><strong>Strict number representation:</strong> Numbers cannot have leading zeros (except <code>0</code> itself), hex prefixes (<code>0xFF</code>), <code>NaN</code>, or <code>Infinity</code>.</li>
  <li><strong>Escaped control characters:</strong> Literal newlines, tabs, and code points U+0000 through U+001F inside strings must be escaped (<code>\\n</code>, <code>\\t</code>, <code>\\u00XX</code>).</li>
</ul>

<h2>Deterministic Key Sorting and Canonical Diffing</h2>
<p>Comparing two API payloads as raw text fails whenever object keys arrive in a different insertion order. Two semantically identical objects can produce dozens of noisy diff lines simply because a backend serializer changed map iteration order. By sorting keys recursively before serializing, you produce a stable representation that makes git diffs, snapshot tests, and cache keys predictable.</p>
<p>The structural diff tab walks both parsed values recursively rather than comparing raw strings. It classifies every difference as <code>added</code>, <code>removed</code>, or <code>changed</code> with an exact JSON path such as <code>limits.timeoutMs</code> or <code>features[2]</code>. This avoids false positives from whitespace differences, indentation choices, or reordered object properties.</p>

<pre><code>// Canonical JSON key sorter for deterministic hashing or snapshot tests
export function stableStringify(value: unknown, space = 2): string {
  const normalize = (node: unknown): unknown =&gt; {
    if (Array.isArray(node)) return node.map(normalize);
    if (node !== null &amp;&amp; typeof node === 'object') {
      const sorted: Record&lt;string, unknown&gt; = {};
      for (const key of Object.keys(node as Record&lt;string, unknown&gt;).sort()) {
        sorted[key] = normalize((node as Record&lt;string, unknown&gt;)[key]);
      }
      return sorted;
    }
    return node;
  };
  return JSON.stringify(normalize(value), null, space);
}</code></pre>

<h2>Formatting Modes Compared</h2>
<table>
  <thead>
    <tr>
      <th>Mode</th>
      <th>Typical Use Case</th>
      <th>Whitespace</th>
      <th>Payload Size Impact</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>2-Space Pretty Print</td>
      <td>Web apps, TypeScript repos, API documentation</td>
      <td>2 ASCII spaces per nesting level</td>
      <td>Moderate increase; highest readability</td>
    </tr>
    <tr>
      <td>4-Space Pretty Print</td>
      <td>Python services, deep nested configs</td>
      <td>4 ASCII spaces per nesting level</td>
      <td>Larger horizontal width on narrow screens</td>
    </tr>
    <tr>
      <td>Tab Indentation</td>
      <td>Accessibility-friendly local editing</td>
      <td>Single <code>\\t</code> per nesting level</td>
      <td>Smaller than multi-space indentation</td>
    </tr>
    <tr>
      <td>Minified</td>
      <td>HTTP bodies, localStorage, environment variables</td>
      <td>Zero insignificant whitespace</td>
      <td>Smallest raw byte size before gzip/brotli</td>
    </tr>
    <tr>
      <td>Sorted Keys</td>
      <td>Diffs, signature payloads, test snapshots</td>
      <td>Configurable indentation with sorted keys</td>
      <td>Same size as equivalent unsorted format</td>
    </tr>
  </tbody>
</table>

<h2>Common Syntax Failures and How to Fix Them</h2>
<h3>1. Unexpected token in JSON at position N</h3>
<p>In V8-based browsers, <code>JSON.parse()</code> reports either a character offset or a line and column number. This tool converts character offsets directly into 1-based line and column coordinates so you can jump straight to the problem. Often the actual mistake is one token earlier—such as a missing closing quote or a trailing comma on the preceding line.</p>

<h3>2. Duplicate Object Keys</h3>
<p>RFC 8259 states that member names within an object should be unique, yet most parsers silently overwrite earlier keys with later ones instead of throwing an error. If your configuration behaves unexpectedly, double-check that the same key does not appear twice inside a single object block.</p>

<h3>3. Large Integer Precision Loss</h3>
<p>JavaScript represents all numbers as IEEE 754 double-precision floats, which only preserve exact integers up to <code>2^53 - 1</code> (<code>9007199254740991</code>). Snowflake IDs, database 64-bit primary keys, and high-precision financial totals should be serialized as strings in JSON rather than raw numbers to prevent silent rounding bugs during parsing.</p>

<h2>Working Safely with JSON in APIs</h2>
<p>When consuming untrusted JSON in backend or frontend code, pair syntax parsing with runtime schema validation using libraries such as Zod, Valibot, or JSON Schema. Syntax validity alone only guarantees that the text obeys RFC 8259 grammar—it does not guarantee that required fields exist or match expected types. For generating TypeScript interfaces and Zod schemas directly from a sample payload, pair this formatter with the <a href="/tools/json-to-typescript">JSON to TypeScript &amp; Zod</a> utility.</p>
<p>Before storing minified JSON in HTTP headers or query parameters, encode it with URL-safe escaping so reserved characters like braces, quotes, and ampersands cannot break routing. When inspecting large API payloads in CI pipelines, enforce a strict byte-size cap before invoking <code>JSON.parse()</code> to prevent excessive memory allocation and event-loop stalls on oversized inputs. You can also measure serialized payload weight directly from the byte counter displayed above the formatted output pane.</p>

<h2>Compression vs Minification</h2>
<p>Minifying JSON removes spaces and newlines, which immediately reduces raw byte count for logs, cookies, and single-line environment variables. Over HTTP, however, gzip and Brotli compression already collapse repeated indentation efficiently, so minification yields smaller marginal gains on compressed network responses than on uncompressed storage. Minify when storing compact values in databases, queues, or browser storage; pretty-print when humans need to inspect, review, or debug the payload.</p>
<p>If you frequently compare webhook versions across deployments, keep a baseline copy of the expected response in version control with sorted keys and 2-space indentation. Running a structural diff before merging API contract changes immediately highlights renamed properties, changed value types, or accidentally removed optional fields before consumers break in production.</p>

<h2>JSON Pointer and Path Reading in Diff Results</h2>
<p>When reviewing structural diff output, each changed entry reports a dotted path for object keys and bracket notation for array indices. For example, <code>limits.timeoutMs</code> identifies the <code>timeoutMs</code> field nested inside the <code>limits</code> object, while <code>features[2]</code> identifies the third item in the <code>features</code> array. If you add or remove an element near the beginning of a long array, every subsequent index shifts and may appear as changed, so keep arrays semantically ordered when comparing snapshots.</p>
<p>For automated contract checks inside continuous integration, you can pair JSON formatting with exit-code validation in shell scripts or Node.js. Rejecting malformed JSON early before deployment avoids breaking client applications, static site builds, and configuration loaders that assume valid UTF-8 RFC 8259 input. Checking keys, maximum nesting depth, and serialized byte size also surfaces accidental payload bloat caused by deeply nested ORM serializations or unpaginated list endpoints.</p>
`,
  overview:
    'Clean up minified API responses, pinpoint syntax errors, sort object keys for stable snapshots, or compare two JSON documents structurally independent of key ordering. All parsing, formatting, and diffing run exclusively inside your browser tab using standard JavaScript APIs, so sensitive payloads, test fixtures, and webhook bodies never leave your machine. That makes it fast for everyday backend debugging, contract checks, and stripping whitespace before embedding JSON inside config files.',
  quickSteps: [
    'Paste raw or minified JSON into the editor to validate syntax and highlight parse errors immediately.',
    'Choose your indentation width, toggle alphabetical key sorting, or switch to minify for compact output.',
    'Open the structural diff view when comparing two API payloads whose key order differs.',
    'Copy the validated output straight into your code, curl request, or snapshot test.',
  ],
  faqs: [
    {
      question: 'Does this JSON formatter send my data to a server?',
      answer: 'No. Parsing, formatting, minifying, key sorting, and structural diffing all execute locally inside your browser with zero network requests and zero payload logging.',
    },
    {
      question: 'Why does valid JavaScript object syntax fail JSON validation?',
      answer: 'Standard JSON (RFC 8259) is stricter than JavaScript object literals. It requires double-quoted keys and strings, forbids trailing commas, and does not allow comments, single quotes, or undefined values.',
    },
    {
      question: 'How does the JSON Diff tab handle reordered keys?',
      answer: 'It compares parsed object trees structurally rather than line by line, so two objects with identical keys and values in different orders report zero differences.',
    },
    {
      question: 'Does key sorting change the order of items inside arrays?',
      answer: 'No. Sorting applies only to object property names recursively. Array element order is semantically significant in JSON and is always preserved exactly as provided.',
    },
    {
      question: 'What is the maximum safe integer in JSON parsed by JavaScript?',
      answer: 'JavaScript numbers are IEEE 754 doubles, so integers outside the range -9007199254740991 to 9007199254740991 lose precision. Transmit 64-bit IDs and currency amounts as strings instead.',
    },
  ],
};
