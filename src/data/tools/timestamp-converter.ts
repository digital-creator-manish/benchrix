import type { ToolDefinition } from './types';

export const timestampConverterTool: ToolDefinition = {
  slug: 'timestamp-converter',
  title: 'Unix Timestamp & Timezone Converter',
  shortName: 'Timestamp Converter',
  category: 'Developer',
  executionMode: 'Browser Local',
  tagline: 'Turn Unix timestamps into readable dates, timezones, and relative time.',
  description: 'Fast browser-based Unix epoch converter supporting seconds, milliseconds, ISO 8601 strings, relative offsets, and major IANA timezones.',
  readingTimeMinutes: 5,
  tags: ['timestamp', 'unix', 'epoch', 'timezone'],
  lastReviewed: '2026-12-19',
  guideTitle: 'Unix Epoch Time, Milliseconds, and Timezone Pitfalls',
  guideSeoTitle: 'Unix Timestamps & Timezone Guide',
  guideDescription: 'Convert Unix seconds vs milliseconds, ISO 8601 strings, and IANA timezones accurately while dodging DST and integer overflow bugs.',
  guideHtml: `
<h2>What Unix Epoch Time Represents</h2>
<p>Unix time counts the number of non-leap seconds elapsed since <code>1970-01-01T00:00:00Z</code> (UTC). Because it is a single timezone-free integer, databases, JWT claims (<code>iat</code>, <code>exp</code>, <code>nbf</code>), log aggregators, and distributed caches rely on epoch timestamps to store instants unambiguously without worrying about Daylight Saving Time transitions or locale formatting rules.</p>
<p>While POSIX systems traditionally measure Unix time in seconds (10 digits for modern dates), JavaScript's <code>Date.now()</code>, Java's <code>Instant.toEpochMilli()</code>, and many analytics pipelines measure milliseconds (13 digits). Mixing the two is a classic production bug: passing seconds to <code>new Date(seconds)</code> produces a date in January 1970, while passing milliseconds to a seconds-based API schedules events thousands of years in the future.</p>

<h2>Seconds vs Milliseconds vs Nanoseconds</h2>
<table>
  <thead>
    <tr>
      <th>Unit</th>
      <th>Typical Digit Count (2020–2030)</th>
      <th>Common Ecosystems</th>
      <th>Example Value</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Seconds (s)</td>
      <td>10 digits</td>
      <td>Linux, POSIX, JWT claims, Stripe API, Python <code>time.time()</code></td>
      <td><code>1766150400</code></td>
    </tr>
    <tr>
      <td>Milliseconds (ms)</td>
      <td>13 digits</td>
      <td>JavaScript <code>Date.now()</code>, Java, Kafka, Discord snowflakes</td>
      <td><code>1766150400000</code></td>
    </tr>
    <tr>
      <td>Microseconds (us)</td>
      <td>16 digits</td>
      <td>PostgreSQL, Python <code>datetime</code>, Chrome trace logs</td>
      <td><code>1766150400000000</code></td>
    </tr>
    <tr>
      <td>Nanoseconds (ns)</td>
      <td>19 digits</td>
      <td>Go <code>time.UnixNano()</code>, Prometheus, kernel tracing</td>
      <td><code>1766150400000000000</code></td>
    </tr>
  </tbody>
</table>

<h2>Automatic Unit Detection</h2>
<p>This converter inspects numeric magnitude automatically. Absolute values smaller than <code>100,000,000,000</code> (11 digits) are interpreted as Unix seconds, while larger integers are treated as milliseconds. You can also paste any ISO 8601 string (such as <code>2026-12-19T12:00:00Z</code> or <code>2026-12-19T17:30:00+05:30</code>) or RFC 2822 date to immediately read its epoch equivalents and timezone conversion.</p>

<pre><code>// Reliable conversion helpers in TypeScript / JavaScript
export function unixSecondsToIso(seconds: number): string {
  return new Date(seconds * 1000).toISOString();
}

export function isoToUnixSeconds(iso: string): number {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) throw new Error('Invalid date string');
  return Math.floor(ms / 1000);
}

// Format for a specific IANA timezone using built-in Intl APIs
const formatted = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Kolkata',
  dateStyle: 'medium',
  timeStyle: 'long',
}).format(new Date('2026-12-19T12:00:00Z'));</code></pre>

<h2>Best Practices for Storing Dates and Times</h2>
<ul>
  <li><strong>Store UTC, render local:</strong> Persist timestamps in UTC (using <code>TIMESTAMPTZ</code> in PostgreSQL or UTC ISO strings in JSON) and convert to the user's IANA timezone only at display time.</li>
  <li><strong>Never store raw offset numbers for future events:</strong> Fixed offsets like <code>-05:00</code> break across Daylight Saving Time changes. Store an IANA timezone name such as <code>America/New_York</code> alongside future scheduled local times.</li>
  <li><strong>Use monotonic clocks for durations:</strong> Wall-clock time can jump backward during NTP adjustments. In application code, measure elapsed latency with <code>performance.now()</code> or monotonic timers instead of subtracting two <code>Date.now()</code> calls.</li>
  <li><strong>Be explicit in API field names:</strong> Name fields <code>createdAtMs</code>, <code>expiresAtUnix</code>, or <code>updatedAtIso</code> so callers never have to guess the expected unit.</li>
</ul>

<h2>Understanding the Year 2038 Problem</h2>
<p>Legacy systems that store Unix seconds in a signed 32-bit integer overflow on <code>2038-01-19T03:14:07Z</code> (value <code>2147483647</code>), wrapping around to December 1901. Modern 64-bit runtimes, PostgreSQL timestamps, and JavaScript's <code>Date</code> (which stores milliseconds as a 64-bit float covering roughly ±270,000 years from 1970) are unaffected, but embedded devices, older MySQL <code>TIMESTAMP</code> columns, and binary protocols with 32-bit fields still require migration planning.</p>

<h2>Debugging Clock Skew in Auth Tokens</h2>
<p>When debugging rejected JWTs or HMAC webhook signatures, compare the token's <code>iat</code> (issued at) and <code>exp</code> (expiration) claims against the live Unix seconds readout at the top of this page. Even a few minutes of clock drift between a container and an identity provider can cause tokens to appear expired or not yet valid (<code>nbf</code>). Most production verifiers allow a small 30-to-60-second clock-skew leeway while keeping NTP synchronization enabled across servers.</p>

<h2>Working with ISO 8601 Timezone Offsets</h2>
<p>ISO 8601 strings make timestamps immediately legible to humans while staying cleanly sortable in lexicographical order when formatted in UTC. A trailing <code>Z</code> denotes zero offset from Coordinated Universal Time (for example, <code>2026-12-19T12:00:00Z</code>). When an offset such as <code>+05:30</code> or <code>-08:00</code> is appended instead, it specifies how far local wall-clock time is ahead of or behind UTC at that exact instant. Always include either <code>Z</code> or an explicit numeric offset—naive date strings without a zone marker are interpreted inconsistently across browsers, Node.js servers, and SQL engines.</p>
<p>In JavaScript, parsing a date-only string like <code>2026-12-19</code> defaults to UTC midnight, whereas parsing a datetime string without an offset like <code>2026-12-19T12:00:00</code> defaults to the local system timezone. That subtle ECMAScript specification rule causes off-by-one-day bugs when tests run on developer laptops in one region and CI runners configured to UTC. Explicitly appending <code>Z</code> eliminates that discrepancy completely.</p>

<h2>Daylight Saving Time (DST) Edge Cases</h2>
<p>Regions that observe Daylight Saving Time introduce two tricky calendar events every year: a spring-forward gap where a local hour does not exist (for example, 02:30 jumps straight to 03:00), and a fall-back overlap where a local hour happens twice. Cron jobs, billing cycles, and reminder notifications scheduled purely by local wall-clock time can silently skip or double-fire during these transitions.</p>
<ul>
  <li><strong>Run batch jobs in UTC:</strong> Daily exports, backups, and billing aggregations should execute on UTC schedules so every day contains exactly 24 hours.</li>
  <li><strong>Convert with IANA zone names:</strong> Prefer <code>America/New_York</code>, <code>Europe/Berlin</code>, or <code>Asia/Kolkata</code> via <code>Intl.DateTimeFormat</code> so the runtime automatically applies historical and future DST rules.</li>
  <li><strong>Store instants as epoch or TIMESTAMPTZ:</strong> Representing past events (orders, logins, audit logs) as UTC instants prevents ambiguity when users travel across timezones.</li>
  <li><strong>Test boundary dates:</strong> Include tests covering leap years (February 29), month ends, midnight UTC rollovers, and DST transitions when building scheduling features.</li>
</ul>

<h2>Leap Seconds and Distributed Log Ordering</h2>
<p>POSIX Unix time intentionally ignores leap seconds, treating every day as strictly 86,400 seconds long. Cloud providers handle occasional leap seconds through leap smearing—slowly adjusting system clocks over several hours so timestamps never jump backward or repeat. Even with smearing, logs collected from multiple machines should never rely solely on wall-clock timestamps to establish exact causal ordering; combine UTC timestamps with monotonic sequence numbers or distributed trace identifiers when debugging race conditions across microservices.</p>

<h2>Quick Conversion Checklist for Incident Response</h2>
<p>During an outage, engineers often pull timestamps from several systems simultaneously: Kubernetes events in ISO UTC, browser console errors in local time, Stripe webhooks in Unix seconds, and application metrics in milliseconds or nanoseconds. Paste any of those values directly into the input field above to align every system onto a single shared timeline. Having seconds, milliseconds, ISO 8601 UTC, relative age, and your selected IANA timezone displayed side by side removes mental arithmetic when writing post-incident timelines and root-cause summaries.</p>
`,
  overview:
    'Convert between Unix epoch seconds, milliseconds, ISO 8601 strings, relative durations, and major IANA timezones in one fast browser workspace. Logs, JWT claims (iat, nbf, exp), database rows, and browser APIs often mix second- and millisecond-precision timestamps, which can silently produce dates in 1970 or far in the future. Instant local conversion removes the guesswork during incident response, debugging cron jobs, and inspecting API expiration headers.',
  quickSteps: [
    'Paste a Unix timestamp (seconds or milliseconds) or an ISO 8601 date string into the converter input.',
    'Check the detected precision unit and review the normalized UTC output right away.',
    'Compare equivalent local wall-clock times across major IANA timezones and relative offsets.',
    'Copy the epoch integer or ISO 8601 timestamp into your query, log filter, or config file.',
  ],
  faqs: [
    {
      question: 'Does this converter accept both seconds and milliseconds?',
      answer: 'Yes. Values with fewer than 12 digits are automatically parsed as Unix seconds, while larger integers are parsed as milliseconds. You can also paste ISO 8601 or RFC 2822 date strings.',
    },
    {
      question: 'Why does Unix time ignore timezones?',
      answer: 'Unix epoch time always measures elapsed seconds since 1970-01-01 00:00:00 UTC. That makes it identical everywhere on Earth at the same instant, eliminating ambiguity across regions.',
    },
    {
      question: 'Why did my timestamp show a date in January 1970?',
      answer: 'That happens when a seconds-based timestamp (10 digits) is passed to a millisecond-based function like JavaScript new Date(value). Multiply seconds by 1000 before constructing a Date.',
    },
    {
      question: 'How should I store timestamps in JSON APIs?',
      answer: 'ISO 8601 UTC strings ending in Z (such as 2026-12-19T12:00:00.000Z) are human-readable, unambiguous, and sortable. If using integers, document the unit explicitly in the field name.',
    },
    {
      question: 'Is my timezone conversion calculated locally?',
      answer: 'Yes. Conversions use your browser built-in Intl.DateTimeFormat API with zero external API calls or server tracking.',
    },
  ],
};
