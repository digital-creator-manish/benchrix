import type { ToolDefinition } from './types';

export const yamlJsonConverterTool: ToolDefinition = {
  slug: 'yaml-json-converter',
  title: 'YAML to JSON & JSON to YAML Converter',
  shortName: 'YAML / JSON',
  category: 'Developer',
  executionMode: 'Browser Local',
  tagline: 'Convert YAML to JSON and JSON to YAML instantly in your browser with key sorting and validation.',
  description: 'Convert YAML to JSON and JSON to YAML locally with block scalars, flow collections, duplicate-key errors, and key sorting.',
  readingTimeMinutes: 6,
  tags: ['yaml', 'json', 'config', 'kubernetes'],
  lastReviewed: '2026-12-25',
  guideTitle: 'YAML vs JSON: Safe Conversion, Subtle Gotchas, and Practical Config Workflows',
  guideSeoTitle: 'YAML vs JSON Conversion Guide',
  guideDescription: 'Convert configs cleanly between YAML and JSON while avoiding tab errors, duplicate keys, unquoted booleans, and comment loss.',
  guideHtml: `
<h2>Why Developers Convert Between YAML and JSON Daily</h2>
<p>Modern infrastructure and application teams live across both formats. Humans usually prefer editing YAML for Kubernetes manifests, GitHub Actions workflows, Docker Compose files, OpenAPI specs, and CI pipelines because it allows comments, avoids trailing-comma errors, and keeps deeply nested configuration readable. Machines, APIs, schema validators, and programmatic scripts overwhelmingly prefer JSON because its grammar is unambiguous, parsing is built into every runtime, and serialization behavior is consistent across languages.</p>
<p>Converting between YAML and JSON directly in the browser keeps credentials, internal hostnames, environment templates, and unreleased deployment manifests on your own device. Zero bytes leave your browser tab, so you can validate a pipeline snippet or turn an API payload into a Kubernetes ConfigMap safely.</p>

<h2>YAML vs JSON Feature Comparison</h2>
<table>
  <thead>
    <tr>
      <th>Feature</th>
      <th>YAML</th>
      <th>JSON</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Comments</td>
      <td>Supported natively with <code>#</code></td>
      <td>Not supported in strict RFC 8259 JSON</td>
    </tr>
    <tr>
      <td>Structure delimiter</td>
      <td>Space indentation (tabs forbidden)</td>
      <td>Braces <code>{}</code>, brackets <code>[]</code>, commas</td>
    </tr>
    <tr>
      <td>Multiline strings</td>
      <td>Block scalars (<code>|</code>, <code>|-</code>, <code>&gt;</code>, <code>&gt;-</code>)</td>
      <td>Escaped <code>\\n</code> sequences inside quotes</td>
    </tr>
    <tr>
      <td>Data types</td>
      <td>Strings, numbers, booleans, null, plus timestamps and binary in YAML 1.1/1.2</td>
      <td>Strings, numbers, booleans, null, objects, arrays</td>
    </tr>
    <tr>
      <td>Duplicate keys</td>
      <td>Rejected by strict parsers; silently overwritten in some older tools</td>
      <td>Discouraged; last key usually wins in <code>JSON.parse</code></td>
    </tr>
    <tr>
      <td>Best suited for</td>
      <td>Hand-edited configs, CI/CD, IaC, OpenAPI authoring</td>
      <td>APIs, storage, logs, schema validation, machine interchange</td>
    </tr>
  </tbody>
</table>

<h2>How Indentation, Block Scalars, and Flow Collections Map to JSON</h2>
<p>Every valid YAML document in the JSON-compatible subset maps directly to nested objects, arrays, and primitives. Block mappings (<code>key: value</code>) become JSON objects, and block sequences prefixed with <code>- </code> become JSON arrays. Inline flow collections such as <code>methods: [GET, POST]</code> or <code>labels: { env: prod, tier: api }</code> translate into the exact same arrays and objects as their multi-line equivalents.</p>
<p>Multiline strings are controlled by block scalar indicators:</p>
<ul>
  <li><strong>Literal block (<code>|</code>):</strong> Preserves every newline verbatim and keeps a single trailing newline. Ideal for embedded shell scripts, TLS certificates, or SQL snippets.</li>
  <li><strong>Literal strip (<code>|-</code>):</strong> Preserves internal newlines while stripping the final trailing newline. Useful when strict config consumers reject extra whitespace at the end of a value.</li>
  <li><strong>Literal keep (<code>|+</code>):</strong> Preserves all trailing blank lines at the end of the block.</li>
  <li><strong>Folded block (<code>&gt;</code> and <code>&gt;-</code>):</strong> Joins single line breaks into spaces while keeping blank lines as paragraph breaks. Handy for long descriptions or policy text.</li>
</ul>

<h2>Production Example: Detecting Unsafe Keys and Avoiding Prototype Pollution</h2>
<p>When converting untrusted YAML or JSON into JavaScript objects, keys named <code>__proto__</code>, <code>constructor</code>, or <code>prototype</code> can mutate object prototypes if assigned naively in older patterns. Defining those properties explicitly avoids prototype traversal while keeping the exact key present for serialization:</p>
<pre><code>const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function setSafeProp(obj: Record&lt;string, unknown&gt;, key: string, value: unknown): void {
  if (UNSAFE_KEYS.has(key)) {
    Object.defineProperty(obj, key, {
      value,
      enumerable: true,
      writable: true,
      configurable: true,
    });
    return;
  }
  obj[key] = value;
}</code></pre>
<p>Similarly, when converting JSON back to YAML, quoting strings that resemble YAML keywords ensures values like <code>"true"</code>, <code>"no"</code>, <code>"1.0"</code>, or <code>"01234"</code> do not silently turn into booleans or numbers when parsed later by a YAML 1.1 consumer.</p>

<h2>Six Classic YAML-to-JSON Pitfalls</h2>
<h3>1. The Norway Problem (<code>no</code>, <code>yes</code>, <code>on</code>, <code>off</code>)</h3>
<p>In YAML 1.1 (still used by some legacy parsers and older CI tooling), unquoted <code>no</code>, <code>yes</code>, <code>on</code>, <code>off</code>, <code>y</code>, and <code>n</code> parse as booleans instead of strings. A country code list containing <code>NO</code> for Norway famously turns into <code>false</code>. Always quote ambiguous two-letter strings in YAML, and rely on YAML 1.2 semantics where only <code>true</code> and <code>false</code> represent booleans.</p>

<h3>2. Leading Zeros and Version Numbers</h3>
<p>Version strings such as <code>1.20</code> or postal codes such as <code>02138</code> become numbers (<code>1.2</code>) when left unquoted in YAML. Always quote semantic versions (<code>"1.20"</code>), TLS versions (<code>"1.2"</code>), zip codes, and phone numbers so string equality checks stay intact after conversion.</p>

<h3>3. Tab Characters in Indentation</h3>
<p>YAML explicitly forbids tab characters (<code>\\t</code>) for structural indentation because different editors expand tabs to 2, 4, or 8 spaces. If a copied snippet fails with a tab-indentation error, replace leading tabs with consistent 2-space or 4-space indentation before converting.</p>

<h3>4. Duplicate Keys Hiding Real Bugs</h3>
<p>Hand-editing a 300-line Kubernetes deployment makes it easy to paste an <code>env:</code> or <code>annotations:</code> block twice at the same indentation level. Strict converters flag duplicate keys immediately with the line number instead of silently dropping the first block during conversion.</p>

<h3>5. Unquoted Colons and Hash Symbols</h3>
<p>Inside a plain scalar, a colon followed by a space (<code>message: error: timeout</code>) or a space followed by a hash (<code>note: item #2</code>) can confuse parsers into treating the remainder as a nested mapping or inline comment. Wrap URLs, log messages, and punctuation-heavy values in single or double quotes when authoring YAML.</p>

<h3>6. Loss of Comments During Round-Trips</h3>
<p>JSON has no comment syntax, so converting YAML to JSON and back to YAML inevitably drops all <code>#</code> comments. Treat YAML as the source of truth when comments document operational decisions, and use JSON only as a generated build artifact or validation view.</p>

<h2>Practical Workflows with Benchrix Tools</h2>
<p>This converter pairs smoothly with the rest of your browser-local workflow:</p>
<ul>
  <li>Convert a GitHub Actions or Compose YAML file to JSON, then paste it into the <a href="/tools/json-to-typescript">JSON to TypeScript &amp; Zod</a> generator to produce strict runtime schemas for validation scripts.</li>
  <li>Toggle <strong>Sort keys</strong> before converting two environment manifests so you can compare them cleanly in the <a href="/tools/diff-checker">Text Diff Checker</a> without noisy reordering diffs.</li>
  <li>Use the <a href="/tools/json-formatter">JSON Formatter, Validator &amp; Diff</a> tool to minify or structurally diff converted JSON payloads against live API responses.</li>
</ul>

<h2>Quick Conversion Checklist</h2>
<ul>
  <li>Quote numeric-looking strings (ports intended as strings, versions, ZIP codes, and boolean words like <code>"on"</code> or <code>"no"</code>).</li>
  <li>Verify zero tab characters exist in leading indentation before committing YAML files.</li>
  <li>Enable key sorting only when comparing configs or normalizing generated output, since sorted keys make diffs deterministic.</li>
  <li>Keep your original commented YAML file under version control rather than replacing it with a comment-stripped round-trip export.</li>
  <li>Double-check multiline scripts using <code>|</code> versus <code>|-</code> to ensure trailing newlines behave the way your runtime expects.</li>
</ul>
`,
  overview:
    'Move cleanly between YAML manifests and structured JSON when working on Kubernetes resources, GitHub Actions workflows, Docker Compose files, and OpenAPI specifications. The client-side parser supports block scalars, flow collections, optional key sorting, and explicit duplicate-key error reporting so subtle indentation or shadowed-key bugs surface before you commit. All conversions execute inside your browser tab without sending configuration files to a remote backend.',
  quickSteps: [
    'Choose the conversion direction (YAML to JSON or JSON to YAML) and paste your configuration snippet.',
    'Configure formatting preferences such as indentation width or alphabetical key sorting.',
    'Watch for duplicate-key or syntax errors reported immediately when parsing malformed YAML.',
    'Copy the converted JSON or YAML output into your schema validator, CLI command, or repository.',
  ],
  faqs: [
    {
      question: 'Does this YAML to JSON converter send my config files to a server?',
      answer: 'No. Parsing, validation, sorting, and serialization all execute locally in your browser using zero network requests.',
    },
    {
      question: 'Why are tabs rejected in YAML indentation?',
      answer: 'The YAML specification forbids tabs for structural indentation because editors render tab widths differently. Replacing leading tabs with 2 or 4 spaces fixes the error immediately.',
    },
    {
      question: 'Does converting YAML to JSON and back preserve comments?',
      answer: 'No. Standard JSON does not support comments, so any # comments in YAML are removed during conversion to JSON. Keep your original YAML as the source of truth if comments matter.',
    },
    {
      question: 'Why does JSON to YAML quote strings like "yes", "on", or "1.2"?',
      answer: 'Some YAML parsers (especially YAML 1.1 tools) coerce unquoted words like yes, no, on, off, and numeric strings into booleans or numbers. Quoting them preserves exact string types during round-trips.',
    },
    {
      question: 'Does the parser catch duplicate keys in YAML mappings?',
      answer: 'Yes. Both block mappings and inline flow mappings report duplicate keys with the line number where the collision occurs so silent overrides do not slip into production configs.',
    },
  ],
};
