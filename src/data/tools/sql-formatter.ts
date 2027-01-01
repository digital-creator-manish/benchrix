import type { ToolDefinition } from './types';

export const sqlFormatterTool: ToolDefinition = {
  slug: 'sql-formatter',
  title: 'SQL Formatter & Minifier',
  shortName: 'SQL Formatter',
  category: 'Developer',
  executionMode: 'Browser Local',
  tagline: 'Format, indent, and minify PostgreSQL, MySQL, SQLite, and standard SQL queries locally.',
  description: 'Format and minify PostgreSQL, MySQL, SQLite, and standard SQL locally with keyword casing, comma style, indent, and comment controls.',
  readingTimeMinutes: 6,
  tags: ['sql', 'postgres', 'mysql', 'database'],
  lastReviewed: '2026-12-25',
  guideTitle: 'Formatting SQL for Readability, Code Reviews, and Safe Debugging',
  guideSeoTitle: 'SQL Formatting & Review Guide',
  guideDescription: 'Keep complex SQL readable with dialect-aware lexing, clean CTE indentation, leading vs trailing commas, and safe minification.',
  guideHtml: `
<h2>Why Clean SQL Formatting Saves Debugging Time</h2>
<p>ORMs, query loggers, observability dashboards, and terminal copy-pastes frequently dump SQL as a single 900-character line packed with nested joins, CTEs, coalesces, and positional parameters. Spotting a missing join predicate, an accidental cross join, or an unindexed filter inside a single-line query wastes minutes during incidents and hides bugs during code review.</p>
<p>This SQL formatter runs locally in your browser using a dialect-aware lexer. It never modifies string literals, quoted identifiers, parameter placeholders (<code>$1</code>, <code>?</code>, <code>:name</code>), or SQL comments, so production query templates stay safe to inspect without leaving your device.</p>

<h2>SQL Formatting Styles and Dialect Differences</h2>
<table>
  <thead>
    <tr>
      <th>Dialect</th>
      <th>Identifier Quotes</th>
      <th>Line Comments</th>
      <th>Common Placeholders &amp; Literals</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>PostgreSQL</td>
      <td><code>"table_name"</code></td>
      <td><code>-- comment</code></td>
      <td><code>$1</code>, <code>::type</code> casts, <code>$$dollar strings$$</code>, <code>-&gt;&gt;</code> JSON operators</td>
    </tr>
    <tr>
      <td>MySQL</td>
      <td><code>&#96;table_name&#96;</code></td>
      <td><code>-- comment</code> or <code># comment</code></td>
      <td><code>?</code> placeholders, backslash string escapes (<code>\\'</code>)</td>
    </tr>
    <tr>
      <td>SQLite</td>
      <td><code>"name"</code>, <code>&#96;name&#96;</code>, or <code>[name]</code></td>
      <td><code>-- comment</code></td>
      <td><code>?</code>, <code>:name</code>, doubled single-quote escapes (<code>''</code>)</td>
    </tr>
    <tr>
      <td>Standard SQL</td>
      <td><code>"table_name"</code></td>
      <td><code>-- comment</code></td>
      <td><code>:name</code>, <code>?</code>, ANSI doubled single quotes</td>
    </tr>
  </tbody>
</table>

<h2>How Lexer-Based Formatting Avoids Breaking Queries</h2>
<p>Regex-only SQL formatters regularly corrupt queries by uppercasing words like <code>from</code> or <code>select</code> inside user strings (<code>'order from store'</code>) or inserting newlines inside block comments and Postgres dollar-quoted function bodies. A proper single-pass lexer classifies every token first—strings, comments, identifiers, operators, placeholders, and bare words—and only applies casing and indentation to actual SQL keywords:</p>
<pre><code>// Only transform unquoted keyword tokens, never strings or identifiers
function applyKeywordCase(token: SqlToken, keywordCase: 'upper' | 'lower' | 'preserve'): string {
  if (token.type !== 'word' || !SQL_KEYWORDS.has(token.upper)) {
    return token.value;
  }
  if (keywordCase === 'upper') return token.upper;
  if (keywordCase === 'lower') return token.value.toLowerCase();
  return token.value;
}</code></pre>
<p>Multi-word clauses such as <code>LEFT OUTER JOIN</code>, <code>GROUP BY</code>, <code>ORDER BY</code>, <code>UNION ALL</code>, <code>INSERT INTO</code>, and <code>ON CONFLICT</code> are matched as single logical units so they stay together on one line instead of breaking awkwardly between words.</p>

<h2>Formatting Choices That Matter in Team Codebases</h2>
<h3>UPPERCASE vs lowercase Keywords</h3>
<p>Traditional SQL style uppercases keywords (<code>SELECT</code>, <code>WHERE</code>, <code>LEFT JOIN</code>) so structural clauses stand out immediately from table and column names even without syntax highlighting. Many modern analytics teams prefer lowercase keywords to match Python, TypeScript, and dbt conventions. Choose whichever matches your repository style—or switch to <strong>Preserve</strong> when tidying indentation on an existing file without generating noisy casing diffs.</p>

<h3>Trailing vs Leading Commas</h3>
<ul>
  <li><strong>Trailing commas (default):</strong> Familiar to JavaScript, TypeScript, and Python developers. Reads naturally from left to right and matches standard SQL documentation.</li>
  <li><strong>Leading commas:</strong> Popular in analytics and data engineering teams because commenting out any column line after the first requires zero edits to the preceding line, reducing diff noise during iterative query tuning.</li>
</ul>

<h3>Minifying SQL Safely</h3>
<p>Clicking <strong>Minify</strong> strips SQL comments and collapses extraneous whitespace into a compact single line while preserving required spaces around tokens and keeping string literals and operators intact. Minification is handy when embedding a verified query inside a single-line log test, CLI flag, or compact payload—just keep formatted multi-line SQL in source control.</p>

<h2>Common SQL Query Review Pitfalls</h2>
<ol>
  <li><strong>Missing Join Condition or Wrong Alias:</strong> Formatting each <code>JOIN ... ON</code> clause on its own line immediately exposes mismatched aliases or accidentally omitted predicates inside <code>WHERE</code> vs <code>ON</code> (critical for <code>LEFT JOIN</code> semantics, since filtering the right table in <code>WHERE</code> converts it into an inner join).</li>
  <li><strong><code>OR</code> Precedence Inside <code>WHERE</code>:</strong> Unparenthesized combinations of <code>AND</code> and <code>OR</code> bind <code>AND</code> tighter than <code>OR</code>. Breaking each <code>AND</code>/<code>OR</code> condition onto an indented line makes missing parentheses jump off the screen.</li>
  <li><strong>Unbounded <code>SELECT *</code> or Missing <code>LIMIT</code>:</strong> Reviewing formatted column lists helps confirm queries select only needed columns and apply pagination limits before running against large production tables.</li>
  <li><strong>Dollar-Quoted Strings and Casts in PostgreSQL:</strong> Selecting the PostgreSQL dialect ensures <code>::timestamptz</code>, <code>-&gt;&gt;</code> JSON extraction operators, <code>$1</code> placeholders, and <code>$$...$$</code> literals remain intact with clean spacing.</li>
  <li><strong>Comments Stripped During Minification:</strong> Double-check that hint comments (such as MySQL optimizer hints <code>/*+ INDEX(...) */</code>) are not stripped if you plan to execute minified output directly in production.</li>
</ol>

<h2>Formatting CTEs vs Nested Subqueries</h2>
<p>Deeply nested subqueries inside <code>FROM</code> or <code>WHERE IN (...)</code> clauses force reviewers to read from the inside out. Extracting intermediate steps into Common Table Expressions (<code>WITH</code> clauses) lets readers trace data flow from top to bottom—first filtering raw rows, then aggregating metrics, and finally joining display columns. This formatter indents both CTE bodies and nested <code>(SELECT ...)</code> subqueries automatically while keeping short aggregate calls such as <code>COALESCE(SUM(total_cents), 0)</code> compact on a single line.</p>
<p>As a quick rule of thumb during pull request reviews:</p>
<ul>
  <li>Keep single-table filters and simple scalar lookups inline when they remain under roughly 80 characters.</li>
  <li>Promote multi-join intermediate sets to named CTEs so each step can be inspected or tested independently with a temporary <code>SELECT * FROM cte_name LIMIT 20</code>.</li>
  <li>Keep window functions (<code>OVER (PARTITION BY ... ORDER BY ...)</code>) clearly separated from surrounding column expressions so frame boundaries are obvious.</li>
</ul>

<h2>Handling Parameterized Queries and ORM Output</h2>
<p>When copying SQL out of Prisma, Drizzle, SQLAlchemy, Hibernate, or PostgreSQL slow-query logs, keep parameter placeholders intact instead of interpolating raw user values inline. PostgreSQL logs often list the query text with <code>$1, $2</code> followed by a separate <code>parameters:</code> line, while MySQL and SQLite drivers emit <code>?</code> placeholders. Formatting the template first preserves exact placeholder numbering so you can paste the clean query directly into <code>EXPLAIN (ANALYZE, BUFFERS)</code> or a database migration script without introducing quoting bugs or risking accidental SQL injection when reusing the snippet in application code.</p>

<h2>Workflows with Other Benchrix Utilities</h2>
<p>Combine the SQL Formatter with the <a href="/tools/diff-checker">Text Diff Checker</a> to compare a slow production query against an optimized rewrite after both are formatted with identical indentation and keyword casing. When inspecting SQL query timings or Unix epoch filters returned from database logs, convert values locally with the <a href="/tools/timestamp-converter">Timestamp &amp; Timezone Converter</a>. If you store SQL migrations or queries inside YAML configuration files, extract and convert them cleanly with the <a href="/tools/yaml-json-converter">YAML / JSON Converter</a>.</p>

<h2>Pre-Review SQL Formatting Checklist</h2>
<ul>
  <li>Pick the matching SQL dialect (PostgreSQL, MySQL, SQLite, or Standard) so comments and quoting rules tokenize properly.</li>
  <li>Use <strong>Preserve</strong> keyword casing when inspecting diffs in legacy repositories to avoid unrelated line edits.</li>
  <li>Inspect every <code>LEFT JOIN</code> predicate and parenthesize mixed <code>AND</code>/<code>OR</code> filters explicitly.</li>
  <li>Verify placeholder syntax (<code>$1</code>, <code>?</code>, <code>:name</code>) remained untouched before pasting back into application code.</li>
  <li>Run <strong>EXPLAIN ANALYZE</strong> on a staging database with representative data volume before shipping complex query changes.</li>
</ul>
`,
  overview:
    'Turn single-line ORM logs, observability traces, and tangled CTEs into readable, consistently indented SQL for PostgreSQL, MySQL, SQLite, and standard SQL dialects. Customize keyword casing, indentation width, comma placement, and comment handling, or minify queries down for compact config files and CLI flags. Formatting runs completely client-side inside your browser tab, so table names, schema hints, and sample query predicates stay private on your device.',
  quickSteps: [
    'Paste a raw or single-line SQL query into the input editor.',
    'Pick your preferred indentation, keyword casing, comma style, and comment preservation options.',
    'Format the query for code reviews and debugging, or minify it when embedding SQL in scripts.',
    'Copy the cleaned output back into your migration, editor, or database client.',
  ],
  faqs: [
    {
      question: 'Does the SQL formatter change text inside string literals or comments?',
      answer: 'No. The tokenizer isolates single-quoted strings, quoted identifiers, dollar-quoted PostgreSQL strings, and comments so keyword casing and line breaks only apply to SQL syntax outside literals.',
    },
    {
      question: 'Which SQL dialects are supported?',
      answer: 'PostgreSQL, MySQL, SQLite, and Standard SQL. Switching dialects adjusts comment syntax (such as # in MySQL), string escaping, and PostgreSQL features like $1 placeholders, :: casts, and dollar-quoted strings.',
    },
    {
      question: 'Does Minify remove comments?',
      answer: 'Yes. Minify strips --, #, and /* */ comments and collapses whitespace to produce a compact single-line query while leaving string literals and operators intact.',
    },
    {
      question: 'What is the difference between trailing and leading commas?',
      answer: 'Trailing commas place the comma at the end of each column line (standard style). Leading commas place it at the start of the next line, which makes commenting out columns or reading diffs easier for some SQL teams.',
    },
    {
      question: 'Is my SQL query uploaded anywhere for formatting?',
      answer: 'No. Formatting and minification happen completely inside your browser tab with zero network requests and zero logging.',
    },
  ],
};
