import type { ToolDefinition } from './types';

export const jsonToTypescriptTool: ToolDefinition = {
  slug: 'json-to-typescript',
  title: 'JSON to TypeScript & Zod',
  shortName: 'JSON to TypeScript',
  category: 'Developer',
  executionMode: 'Browser Local',
  tagline: 'Paste sample JSON and get clean TypeScript types and Zod schemas instantly.',
  description: 'Convert raw JSON payloads into strict TypeScript interfaces, type aliases, and matching Zod validation schemas locally in your browser.',
  readingTimeMinutes: 8,
  tags: ['TypeScript', 'Zod', 'JSON', 'Type Inference', 'Runtime Validation'],
  lastReviewed: '2026-12-13',
  guideTitle: 'Structural Type Inference, Runtime Boundary Validation with Zod, and Heterogeneous JSON Merging',
  guideSeoTitle: 'JSON to TypeScript & Zod Schema Guide',
  guideDescription: 'Infer strict TypeScript interfaces and matching Zod schemas from raw API payloads, including optional fields and mixed arrays.',
  guideHtml: `
<h2>Why Compile-Time TypeScript Types Alone Do Not Protect API Boundaries</h2>
<p>TypeScript's type system is structurally erased during compilation to JavaScript. When an application calls <code>const payload = (await res.json()) as WebhookEvent</code>, the <code>as</code> assertion executes zero runtime checks. If an upstream webhook vendor renames a field, returns <code>null</code> instead of an empty array, or sends a string where a number was expected, TypeScript passes compilation cleanly and crashes later at runtime with <code>Cannot read properties of undefined</code> deep inside business logic.</p>

<p>Generating both static TypeScript definitions and an executable schema validator such as <strong>Zod</strong> solves both halves of the contract: TypeScript enforces compile-time ergonomics across internal modules, while Zod parses untrusted wire payloads at ingress boundaries and narrows them into exact inferred types via <code>z.infer&lt;typeof Schema&gt;</code>.</p>

<h3>How Structural JSON-to-AST Type Inference Works</h3>
<p>Converting an arbitrary JSON document into clean, idiomatic TypeScript requires walking the parsed value tree recursively and building an intermediate type Abstract Syntax Tree (AST) before emitting code:</p>

<ol>
  <li><strong>Primitive Classification:</strong> Scalar JSON values map directly to <code>string</code>, <code>number</code>, <code>boolean</code>, and <code>null</code>. Empty arrays lack runtime evidence and infer conservatively as <code>unknown[]</code> rather than unsound <code>any[]</code>.</li>
  <li><strong>Heterogeneous Array Merging:</strong> Real API payloads frequently contain arrays whose elements differ slightly—for example, event item 1 has <code>{ id, kind, durationMs }</code> while item 2 adds <code>{ reason }</code>. A naive generator emits a verbose union of two nearly identical anonymous object types. A structural merger computes the union of all keys across array objects, marks keys absent from any element as optional (<code>reason?: string</code>), and recursively merges shared field types.</li>
  <li><strong>Structural Deduplication &amp; Naming:</strong> Extracted nested objects receive deterministic PascalCase names derived from their parent property key, with canonical structural signatures preventing duplicate identical interfaces while disambiguating colliding names cleanly.</li>
  <li><strong>Valid Identifier Escaping:</strong> JSON keys containing hyphens or spaces (such as <code>"content-type"</code> or <code>"@context"</code>) are quoted cleanly as valid TypeScript and Zod object properties.</li>
</ol>

<h2>Production Boundary Validation Pattern in TypeScript</h2>
<p>When consuming external webhooks or third-party REST APIs, pair generated TypeScript types with a strict Zod boundary parser that distinguishes transport errors from schema drift.</p>

<pre><code class="language-typescript">import { z } from 'zod';

export const EventItemSchema = z.object({
  id: z.string(),
  kind: z.string(),
  durationMs: z.number(),
  reason: z.string().optional(),
});

export const AuditWebhookSchema = z.object({
  requestId: z.string(),
  status: z.string(),
  events: z.array(EventItemSchema),
});

export type AuditWebhook = z.infer&lt;typeof AuditWebhookSchema&gt;;

export async function parseWebhookSafely(request: Request): Promise&lt;AuditWebhook&gt; {
  const raw: unknown = await request.json();
  const parsed = AuditWebhookSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) =&gt; \`\${i.path.join('.')}: \${i.message}\`)
      .join('; ');
    throw new Error(\`Webhook schema validation failed: \${issues}\`);
  }
  return parsed.data;
}
</code></pre>

<h2><code>interface</code> vs. <code>type</code> vs. Zod Schema Comparison</h2>
<table>
  <thead>
    <tr>
      <th>Construct</th>
      <th>Runtime Cost</th>
      <th>Declaration Merging</th>
      <th>Union / Tuple Support</th>
      <th>Primary Use Case</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>TypeScript <code>interface</code></td>
      <td>Zero (erased)</td>
      <td>Yes (extensible via <code>extends</code>)</td>
      <td>Object shapes only</td>
      <td>Public library contracts, object models, class implementations</td>
    </tr>
    <tr>
      <td>TypeScript <code>type</code> alias</td>
      <td>Zero (erased)</td>
      <td>No (closed)</td>
      <td>Full unions, intersections, tuples</td>
      <td>Root union types, array aliases, discriminated unions</td>
    </tr>
    <tr>
      <td>Zod <code>z.object(...)</code></td>
      <td>Microsecond validation</td>
      <td>Via <code>.extend()</code> / <code>.merge()</code></td>
      <td><code>z.union</code>, <code>z.discriminatedUnion</code></td>
      <td>HTTP inputs, webhook payloads, env vars, LLM structured outputs</td>
    </tr>
  </tbody>
</table>

<h2>Real-World Edge Cases and Pitfalls</h2>
<ul>
  <li><strong><code>null</code> vs. <code>undefined</code> (Optional) Semantics:</strong> In JSON, <code>{ "lastLoginAt": null }</code> explicitly transmits the key with a <code>null</code> value, whereas an omitted key means <code>undefined</code>. Strict TypeScript distinguishes <code>string | null</code> from <code>?: string</code>. In Zod, <code>.nullable()</code> permits <code>null</code>, <code>.optional()</code> permits <code>undefined</code>, and <code>.nullish()</code> permits both.</li>
  <li><strong>64-Bit Integer Precision Loss in JSON:</strong> JavaScript <code>JSON.parse</code> converts all JSON numbers into IEEE-754 double-precision floats, silently losing precision on 64-bit snowflake IDs larger than <code>Number.MAX_SAFE_INTEGER</code> (<code>2^53 - 1</code>). APIs transmitting 64-bit IDs should serialize them as strings.</li>
  <li><strong>Unknown Keys Stripping vs. Passthrough:</strong> By default, Zod's <code>z.object(...)</code> strips unrecognized keys during <code>.parse()</code>. If you forward webhooks downstream or require strict rejection of unexpected properties, explicitly append <code>.passthrough()</code> or <code>.strict()</code>.</li>
  <li><strong>Single-Sample Bias in Type Inference:</strong> Inferring types from one sample payload cannot reveal enum variants or optional fields that happened to be populated in that example. Feed representative multi-item arrays containing edge cases (nulls, empty lists, optional keys) into the generator.</li>
</ul>

<h2>Type-Safe API Integration Workflow</h2>
<p>When integrating a new external API, capture three real responses (success, partial/nullable fields, and paginated array edge cases), generate base TypeScript interfaces and Zod schemas, refine free-form <code>z.string()</code> fields into <code>z.enum([...])</code> or <code>z.string().datetime()</code> constraints where the specification guarantees invariants, and wrap every <code>fetch</code> call in <code>safeParse</code> so upstream breaking changes surface immediately with field-level diagnostics.</p>

<h3>Discriminated Unions for Polymorphic Webhook Payloads</h3>
<p>Real webhook APIs frequently multiplex multiple event schemas onto a single HTTP endpoint, distinguished by a literal <code>type</code> or <code>event</code> field—for example, <code>invoice.paid</code> carrying <code>amountCents</code> and <code>invoice.failed</code> carrying <code>failureCode</code>. Inferring a single flat interface with optional properties for every variant forces downstream handlers to write repetitive null checks on every property. Instead, refine the generated schemas into a TypeScript discriminated union paired with Zod's <code>z.discriminatedUnion('type', [...])</code>, which inspects the tag field in <code>O(1)</code> time instead of testing every union branch sequentially.</p>
<p>Combining discriminated unions with TypeScript's exhaustive <code>never</code> check inside a <code>switch</code> statement ensures that adding a new event variant to the Zod schema immediately causes a compile-time error in every unhandled consumer switch block across the repository.</p>

<h3>Handling Recursive Tree Payloads Safely</h3>
<p>JSON payloads representing nested comment threads, AST nodes, or organizational hierarchies require recursive types. While TypeScript interfaces support direct self-reference natively (<code>children: TreeNode[]</code>), Zod schemas require wrapping the recursive field in <code>z.lazy(() =&gt; TreeNodeSchema)</code> alongside an explicit TypeScript type annotation so the compiler can resolve the circular value reference without hitting infinite type expansion depth.</p>

<h3>Strict Mode Compilation and Property Naming Hygiene</h3>
<p>Always compile generated models with <code>"strict": true</code> and <code>"noUncheckedIndexedAccess": true</code> in <code>tsconfig.json</code>. Enabling <code>noUncheckedIndexedAccess</code> forces array indexing (<code>items[0]</code>) and dynamic record lookups (<code>map[key]</code>) to evaluate to <code>T | undefined</code>, catching missing bounds checks before production traffic exposes empty arrays.</p>
<p>Similarly, when ingesting external JSON whose property names use <code>snake_case</code> (such as Python FastAPI or PostgreSQL row exports) into a <code>camelCase</code> TypeScript domain layer, avoid manual property copying at every call site. Either validate raw snake_case fields in an ingress schema and transform them via Zod's <code>.transform()</code> into canonical camelCase domain models at the edge boundary, or preserve the wire naming convention consistently across API client interfaces so schema diffs remain immediately traceable against backend OpenAPI definitions.</p>
`,
  overview:
    'Turn sample API responses or webhook payloads into strict TypeScript interfaces, type aliases, and matching Zod runtime validation schemas in seconds. Static TypeScript types vanish at compile time, so pairing generated types with Zod schemas helps guard application boundaries against unexpected nulls, missing keys, or changed field types in production JSON. All inference happens locally inside your browser tab with no external API calls or schema uploads.',
  quickSteps: [
    'Paste a representative JSON object or array payload into the input editor.',
    'Set a root type name and select whether to generate TypeScript interfaces, type aliases, or Zod schemas.',
    'Review inferred optional properties, nested objects, and array union types for accuracy against your API contract.',
    'Copy the generated TypeScript and Zod output into your module and tighten domain-specific constraints.',
  ],
  faqs: [
    {
      question: 'When should I choose TypeScript interface over type?',
      answer:
        'For plain object shapes, interface and type behave nearly identically in modern TypeScript, though interface yields clearer hover diagnostics in large codebases and supports extends. Use type when the root JSON value is an array, primitive, or union.',
    },
    {
      question: 'Why does the tool infer empty JSON arrays as unknown[] instead of any[]?',
      answer:
        'Using unknown[] preserves strict type safety under TypeScript strict mode by forcing callers to narrow element types before dereferencing properties, whereas any[] disables compiler checks silently.',
    },
    {
      question: 'How does Zod handle nullable fields differently from optional fields?',
      answer:
        'z.string().nullable() accepts string or null but requires the key to exist, whereas z.string().optional() accepts string or undefined (omitted key) and rejects null. Combine both with .nullable().optional() or .nullish() when APIs vary.',
    },
    {
      question: 'How are arrays containing objects with differing keys handled?',
      answer:
        'The structural inference pass merges all object elements inside the array into a unified shape where keys present in every element remain required and keys missing from one or more elements are marked optional (?).',
    },
    {
      question: 'Does this converter upload my JSON payload to any server?',
      answer:
        'No. JSON parsing, AST type merging, TypeScript emission, and Zod schema generation execute 100% locally inside your browser JavaScript runtime.',
    },
  ],
};
