import type { ToolDefinition } from './types';

export const regexTesterTool: ToolDefinition = {
  slug: 'regex-tester',
  title: 'Regex Tester & ReDoS Checker',
  shortName: 'Regex Tester',
  category: 'Developer',
  executionMode: 'Browser Local',
  tagline: 'Test regex patterns live, see matches and groups, and catch slow patterns.',
  description: 'Test regular expressions live with flags, capture groups, common dev presets, and static catastrophic backtracking (ReDoS) warnings.',
  readingTimeMinutes: 9,
  tags: ['Regex', 'ReDoS', 'Backtracking', 'Security', 'Validation'],
  lastReviewed: '2026-12-13',
  guideTitle: 'NFA Regex Engine Internals, Catastrophic Backtracking (ReDoS), and Safe Pattern Design',
  guideSeoTitle: 'Regex Backtracking & ReDoS Safety Guide',
  guideDescription: 'Spot exponential NFA backtracking before it hits production, read nested quantifier risks, and rewrite unsafe regexes safely.',
  guideHtml: `
<h2>How Backtracking NFA Regex Engines Evaluate Patterns</h2>
<p>JavaScript's <code>RegExp</code>, Python's <code>re</code>, Java's <code>Pattern</code>, and PCRE implement Nondeterministic Finite Automaton (NFA) engines driven by backtracking. Unlike Thompson NFA or DFA engines (such as Google's <code>RE2</code> and Rust's <code>regex</code> crate), which guarantee linear <code>O(n)</code> matching time in the length of the input string, a backtracking NFA explores one candidate match path at a time and records choice points whenever it encounters quantifiers (<code>*</code>, <code>+</code>, <code>?</code>, <code>{m,n}</code>) or alternations (<code>|</code>).</p>

<p>When a downstream token fails to match, the engine pops the most recent choice point from its backtracking stack and retries an alternative split of characters. On valid inputs that match early, backtracking finishes in microseconds. On crafted <em>failing</em> inputs that match a repeating prefix and fail on the final sentinel character, an ambiguous pattern forces the engine to explore exponentially many equivalent partitions before concluding no match exists.</p>

<h3>Anatomy of Regular Expression Denial of Service (ReDoS)</h3>
<p>Because JavaScript executes on a single-threaded event loop in both browsers and Node.js / edge worker isolates, a single ReDoS evaluation taking 10 seconds freezes the entire worker for every concurrent user. Static analysis identifies three high-risk structural signatures:</p>

<ul>
  <li><strong>Nested Unbounded Quantifiers:</strong> Patterns like <code>^([a-zA-Z0-9]+)+$</code> or <code>(\w+\s*)+$</code> allow the inner <code>+</code> and outer <code>+</code> to partition a 30-character alphanumeric prefix in <code>2^29</code> ways when terminated by a single invalid character like <code>"!"</code>.</li>
  <li><strong>Overlapping Alternations Inside Quantified Groups:</strong> Patterns like <code>(a|ab)+$</code> or <code>(\d+|\w+)+$</code> create multiple paths consuming the same prefix characters on every repetition.</li>
  <li><strong>Adjacent Competing Unbounded Tokens:</strong> Sequences such as <code>.*\s+.*=</code> force quadratic <code>O(n^2)</code> or cubic backtracking across long log lines that lack the trailing <code>=</code> delimiter.</li>
</ul>

<h2>Production Safe Regex &amp; Input Guard Implementation</h2>
<p>When validating untrusted user inputs with JavaScript <code>RegExp</code>, enforce strict maximum string lengths before matching, eliminate nested quantifiers by refactoring character classes, and prefer linear-time string methods or non-backtracking parsers for complex grammars.</p>

<pre><code class="language-typescript">// VULNERABLE: Nested quantifiers (+ inside +) cause O(2^n) backtracking on trailing "!"
// const unsafeSlug = /^([a-z0-9]+-?)+$/;

// SAFE: Deterministic separator alternation with zero ambiguous partitioning
const SAFE_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function validateSlugSafely(input: string): boolean {
  if (input.length === 0 || input.length &gt; 128) {
    return false;
  }
  return SAFE_SLUG_REGEX.test(input);
}

// SAFE: Bounded character-class negation instead of greedy ".*" between delimiters
const SAFE_QUOTED_KEY_VALUE = /^([A-Za-z0-9_]+)="([^"\\r\\n]{0,512})"$/;

export function parseKeyValueLine(line: string): { key: string; value: string } | null {
  if (line.length &gt; 1024) return null;
  const match = SAFE_QUOTED_KEY_VALUE.exec(line);
  if (!match) return null;
  return { key: match[1]!, value: match[2]! };
}
</code></pre>

<h2>Regex Engine &amp; Strategy Comparison</h2>
<table>
  <thead>
    <tr>
      <th>Engine / Approach</th>
      <th>Worst-Case Time</th>
      <th>Backreferences &amp; Lookarounds</th>
      <th>ReDoS Exposure</th>
      <th>Recommended Production Role</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Backtracking NFA (JS <code>RegExp</code>, Python <code>re</code>)</td>
      <td>Exponential <code>O(2^n)</code></td>
      <td>Supported</td>
      <td>High if nested quantifiers used</td>
      <td>Short bounded inputs with audited deterministic patterns</td>
    </tr>
    <tr>
      <td>Thompson NFA / DFA (RE2, Rust <code>regex</code>)</td>
      <td>Linear <code>O(n)</code></td>
      <td>Not supported</td>
      <td>Immune</td>
      <td>WAF rules, log routing, untrusted user-authored search filters</td>
    </tr>
    <tr>
      <td>PCRE2 with Atomic Groups (<code>(?&gt;...)</code>) / Possessive (<code>++</code>)</td>
      <td>Linear when pruned</td>
      <td>Supported</td>
      <td>Mitigated with explicit pruning</td>
      <td>High-throughput protocol parsers where backtracking is bounded</td>
    </tr>
    <tr>
      <td>Dedicated Parser / <code>URL</code> / <code>JSON.parse</code></td>
      <td>Linear <code>O(n)</code></td>
      <td>Not applicable</td>
      <td>Immune</td>
      <td>HTML, URLs, email headers, CSV, and nested structured data</td>
    </tr>
  </tbody>
</table>

<h2>Real-World Regex Edge Cases and Security Pitfalls</h2>
<ul>
  <li><strong>Stateful <code>RegExp.prototype.test()</code> with Global Flag <code>/g</code>:</strong> Calling <code>/foo/g.test(str)</code> mutates <code>regex.lastIndex</code> after each match. Reusing a module-level <code>/g</code> regex across requests causes alternating <code>true</code>/<code>false</code> results on identical inputs! Never attach <code>/g</code> to validation patterns.</li>
  <li><strong><code>^</code> and <code>$</code> vs. Multiline Flag <code>/m</code>:</strong> Without <code>/m</code>, <code>^</code> and <code>$</code> match the start and end of the entire string. With <code>/m</code>, they match the start and end of <em>any line</em>—meaning an allowlist check using <code>/^[a-z]+$/m</code> accepts <code>"valid\n&lt;script&gt;"</code> if only the first line passes.</li>
  <li><strong>Dot (<code>.</code>) Without Dotall Flag <code>/s</code>:</strong> By default, <code>.</code> matches every character <em>except</em> newline terminators (<code>\n</code>, <code>\r</code>, <code>\u2028</code>, <code>\u2029</code>). Enable <code>/s</code> when intentional multi-line matching is needed, or use negated character classes like <code>[^"]*</code>.</li>
  <li><strong>Unescaped Literal Dots in Hostnames:</strong> Writing <code>https://api.example.com</code> in a regex allows <code>https://apixexampleacom</code> because unescaped <code>.</code> matches any character. Always escape literal dots as <code>\.</code> inside domain patterns.</li>
</ul>

<h2>Pattern Auditing and Verification Workflow</h2>
<p>Before deploying a regular expression into API validation or log extraction code, verify four criteria: confirm the pattern contains no nested quantifiers or overlapping quantified alternations; verify all literal dots and hyphens in character classes are intentional; test both valid matches and <em>near-miss invalid strings</em> (strings matching 95% of the pattern before failing on the final character); and enforce an explicit maximum string length check before invoking <code>RegExp.exec</code> or <code>RegExp.test</code>.</p>

<h3>Unicode Mode (<code>/u</code>) and Surrogate Pair Pitfalls</h3>
<p>Standard JavaScript strings are UTF-16 code-unit sequences, meaning characters outside the Basic Multilingual Plane (such as mathematical symbols, historic scripts, and four-byte emojis) occupy two UTF-16 code units (a surrogate pair). Without the <code>/u</code> Unicode flag, a single dot <code>.</code> matches only half of a surrogate pair, and character ranges like <code>[a-z]</code> behave subtly differently under case-folding. Enabling <code>/u</code> activates full code-point matching, enables Unicode property escapes such as <code>\p{Letter}</code> and <code>\p{Script=Latin}</code>, and turns invalid escape sequences (like <code>\a</code>) into immediate syntax errors rather than silently matching literal characters.</p>

<h3>Named Capture Groups and Maintainable Parsing</h3>
<p>Positional capture groups (<code>match[1]</code>, <code>match[2]</code>) become brittle whenever an engineer inserts a new parenthesized group earlier in a complex log-parsing regex, silently shifting every downstream index. ECMAScript named capture groups—written <code>(?&lt;timestamp&gt;\d{4}-\d{2}-\d{2})</code> and accessed via <code>match.groups?.timestamp</code>—eliminate index drift while serving as inline documentation. Combine named groups with non-capturing groups <code>(?:...)</code> for grouping alternations that do not need extraction, reducing allocation overhead inside tight parsing loops.</p>

<h3>Pre-Compiling Patterns vs. Hot-Loop Re-Instantiation</h3>
<p>Constructing <code>new RegExp(pattern, flags)</code> inside high-frequency request handlers or per-row stream transforms forces the JavaScript engine to re-parse and compile the NFA bytecode repeatedly on every iteration. Hoist static regular expressions to module scope so V8 or JavaScriptCore compiles the automaton once at startup. When patterns must be built dynamically from runtime configuration strings, validate them through a static ReDoS check, escape special metacharacters in literal substrings, and store compiled instances in a bounded LRU map rather than recompiling per request.</p>
`,
  overview:
    'Experiment with regular expressions against real test strings while inspecting live match ranges, capture groups, and regex flags directly in the browser. Beyond matching, a static analyzer scans patterns for nested quantifiers and overlapping alternations that commonly trigger catastrophic backtracking (ReDoS) in NFA engines like JavaScript RegExp. Testing locally keeps log excerpts, validation inputs, and proprietary pattern rules off external servers.',
  quickSteps: [
    'Enter your regular expression pattern (or load a common preset) and toggle flags such as global, case-insensitive, or multiline.',
    'Paste one or more sample lines into the test input box to highlight every match immediately.',
    'Inspect captured group indexes and values below the editor to confirm extraction logic.',
    'Review any ReDoS backtracking warnings before shipping user-facing validation regexes to production.',
  ],
  faqs: [
    {
      question: 'Why does a ReDoS regex only hang on invalid inputs instead of valid matches?',
      answer:
        'When an input matches, a backtracking engine succeeds on the first greedy path and returns immediately. Only when the final character fails must the engine unwind and exhaustively test every alternative partition of earlier characters.',
    },
    {
      question: 'Why should validation regexes never include the /g global flag?',
      answer:
        'With /g enabled, calling regex.test(value) updates regex.lastIndex to the end of the match. The next call to test() starts searching from lastIndex instead of index 0, causing intermittent false negatives on repeated validations.',
    },
    {
      question: 'How do I fix a nested quantifier pattern like ^([a-z0-9]+-?)+$?',
      answer:
        'Factor out the ambiguity so separators cannot be empty between repeated groups. Rewriting it as ^[a-z0-9]+(?:-[a-z0-9]+)*$ forces a mandatory hyphen before every subsequent alphanumeric group, eliminating exponential backtracking.',
    },
    {
      question: 'What is the security risk of using the /m multiline flag on input allowlists?',
      answer:
        'With /m enabled, ^ and $ match line boundaries rather than string boundaries. An attacker can embed a valid first line followed by a newline and malicious payload on line two and still pass regex.test().',
    },
    {
      question: 'Does JavaScript support atomic groups or possessive quantifiers to stop backtracking?',
      answer:
        'Standard ECMAScript RegExp does not natively support possessive quantifiers (*+, ++) or atomic groups ((?>...)), though lookahead-emulation tricks exist. The cleanest fix in JavaScript is deterministic pattern factoring plus explicit input length caps.',
    },
  ],
};
