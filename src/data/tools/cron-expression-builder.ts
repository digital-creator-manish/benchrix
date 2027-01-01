import type { ToolDefinition } from './types';

export const cronExpressionBuilderTool: ToolDefinition = {
  slug: 'cron-expression-builder',
  title: 'Cron Expression Builder',
  shortName: 'Cron Builder',
  category: 'Developer',
  executionMode: 'Browser Local',
  tagline: 'Build and test cron schedules in plain English and preview the next 10 run times.',
  description: 'Validate 5-field POSIX and 6-field Quartz or EventBridge cron expressions with plain-English breakdowns and the next 10 run timestamps.',
  readingTimeMinutes: 8,
  tags: ['Cron', 'POSIX', 'AWS EventBridge', 'Quartz', 'Scheduling', 'UTC'],
  lastReviewed: '2026-12-13',
  guideTitle: 'POSIX vs. Quartz vs. AWS EventBridge Cron Semantics and Distributed Scheduler Pitfalls',
  guideSeoTitle: 'POSIX vs Quartz vs EventBridge Cron Guide',
  guideDescription: 'Compare 5-field POSIX, Quartz, and AWS EventBridge cron syntax, avoid DST scheduling traps, and debug missed or duplicate jobs.',
  guideHtml: `
<h2>Cron Dialect Divergence: POSIX, Quartz, and AWS EventBridge</h2>
<p>Although developers often speak of "cron syntax" as a single standard, production infrastructure uses three distinct dialects with incompatible field counts and day-matching semantics. Copying an expression verbatim between Linux <code>crontab</code>, Spring/Quartz, and AWS EventBridge frequently results in silent syntax rejections or jobs executing on unexpected days.</p>

<ul>
  <li><strong>5-Field POSIX Cron:</strong> Used by Unix <code>crond</code>, Kubernetes <code>CronJob</code>, GitHub Actions <code>schedule</code>, and Cloudflare Workers <code>crons</code>. Fields represent <code>minute hour day-of-month month day-of-week</code>. Both <code>0</code> and <code>7</code> represent Sunday.</li>
  <li><strong>6-Field Quartz Cron (Seconds First):</strong> Used by Java Quartz, Spring <code>@Scheduled</code>, and Hangfire. Prepends a <code>seconds</code> field at index 0 (<code>sec min hour dom mon dow</code>) and introduces the <code>?</code> ("no specific value") token to prevent conflicting day-of-month and day-of-week constraints.</li>
  <li><strong>6-Field AWS EventBridge Cron (Year Last):</strong> Used by Amazon EventBridge and CloudWatch Rules. Retains minute-level granularity at index 0 and appends a <code>year</code> field at the end (<code>min hour dom mon dow year</code>), requiring <code>?</code> in either day-of-month or day-of-week whenever the other is specified.</li>
</ul>

<h3>The POSIX Day-of-Month vs. Day-of-Week OR Rule</h3>
<p>One of the most notorious traps in 5-field POSIX cron is how <code>day-of-month</code> (field 3) and <code>day-of-week</code> (field 5) interact. When one of the two fields is wildcard <code>*</code>, only the restricted field governs execution. However, when <strong>both</strong> fields are restricted (not <code>*</code>), POSIX cron evaluates them with logical <strong>OR</strong> rather than AND! For example, <code>0 9 1-7 * 1</code> does not mean "Monday in the first week of the month at 09:00"—it runs on days 1 through 7 of every month <em>AND</em> on every Monday all month long.</p>

<p>To express "first Monday of the month" reliably in POSIX cron, either guard the command inside the script itself (e.g., checking <code>date +%d</code> is &lt;= 7) or use a scheduler supporting Quartz <code>1#1</code> / EventBridge <code>MON#1</code> nth-weekday syntax.</p>

<h2>Production Idempotent Cron Worker Pattern</h2>
<p>Cloud schedulers guarantee <em>at-least-once</em> trigger delivery, meaning transient network partitions or worker restarts can fire the same minute slot twice, while long-running jobs can overlap the next tick. Production cron handlers should compute a deterministic idempotency window key and acquire a lease before running side effects.</p>

<pre><code class="language-typescript">export interface ScheduledEvent {
  cron: string;
  scheduledTime: number; // epoch milliseconds
}

export async function runIdempotentCronJob(
  event: ScheduledEvent,
  acquireLease: (key: string, ttlSeconds: number) =&gt; Promise&lt;boolean&gt;,
  executeTask: () =&gt; Promise&lt;void&gt;,
): Promise&lt;{ executed: boolean; slotKey: string }&gt; {
  // Floor to the scheduled minute boundary in UTC to deduplicate retries
  const minuteEpoch = Math.floor(event.scheduledTime / 60_000) * 60;
  const slotKey = \`cron-lock:\${event.cron}:\${minuteEpoch}\`;

  const locked = await acquireLease(slotKey, 300);
  if (!locked) {
    return { executed: false, slotKey };
  }

  await executeTask();
  return { executed: true, slotKey };
}
</code></pre>

<h2>Cron Dialect Feature Comparison</h2>
<table>
  <thead>
    <tr>
      <th>Feature</th>
      <th>5-Field POSIX</th>
      <th>6-Field Quartz</th>
      <th>6-Field AWS EventBridge</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Field Order</td>
      <td><code>min hour dom mon dow</code></td>
      <td><code>sec min hour dom mon dow</code></td>
      <td><code>min hour dom mon dow year</code></td>
    </tr>
    <tr>
      <td>Seconds Granularity</td>
      <td>No (1-minute minimum)</td>
      <td>Yes (field 0: 0–59)</td>
      <td>No (1-minute minimum)</td>
    </tr>
    <tr>
      <td><code>?</code> Unspecified Day Token</td>
      <td>Not supported</td>
      <td>Required in dom or dow</td>
      <td>Required in dom or dow</td>
    </tr>
    <tr>
      <td>Sunday Numeric Value</td>
      <td><code>0</code> or <code>7</code></td>
      <td><code>1</code> (or <code>SUN</code>)</td>
      <td><code>1</code> (or <code>SUN</code>)</td>
    </tr>
    <tr>
      <td><code>dom</code> + <code>dow</code> Both Set</td>
      <td>Logical OR (fires on either)</td>
      <td>Disallowed (must use <code>?</code> in one)</td>
      <td>Disallowed (must use <code>?</code> in one)</td>
    </tr>
  </tbody>
</table>

<h2>Real-World Scheduling Pitfalls and Edge Cases</h2>
<ul>
  <li><strong>Daylight Saving Time (DST) Skipped and Repeated Hours:</strong> Scheduling jobs at <code>02:30</code> in a local timezone such as <code>America/New_York</code> causes the job to be skipped completely on spring-forward Sunday and executed twice on fall-back Sunday. Always run infrastructure cron schedules in <code>UTC</code> whenever business logic allows.</li>
  <li><strong>Top-of-Hour Thundering Herd:</strong> Scheduling hundreds of microservices at <code>0 * * * *</code> or <code>0 0 * * *</code> concentrates database connection spikes and API bursts into the exact 00th second of UTC midnight. Stagger non-time-critical batch jobs using prime offsets such as <code>17 3 * * *</code> or random jitter.</li>
  <li><strong>Day-31 Month Skipping:</strong> An expression like <code>0 0 31 * *</code> executes only seven times per year (months with 31 days) and skips February, April, June, September, and November silently.</li>
  <li><strong>Step Semantics Inside Ranges:</strong> Writing <code>5/15 * * * *</code> means minutes <code>5, 20, 35, 50</code> (starting at 5, stepping by 15 until 59), whereas <code>*/15</code> means <code>0, 15, 30, 45</code>.</li>
</ul>

<h2>Debugging Missed or Duplicate Cron Executions</h2>
<p>When a scheduled job misses an expected run or fires unexpectedly, check four dimensions: confirm whether the platform runtime interprets expressions in UTC or a host-local timezone; verify field count and dialect (especially whether field 0 is seconds or minutes); check if both day-of-month and day-of-week were accidentally populated in POSIX mode; and verify previous execution duration did not exceed the interval under a <code>Forbid</code> concurrency policy.</p>

<h3>Kubernetes CronJob Concurrency Policies and Deadline Budgets</h3>
<p>In container orchestration platforms such as Kubernetes, defining a schedule is only half the configuration. Three operational fields determine how the scheduler handles slow or backlogged jobs:</p>
<ul>
  <li><strong><code>concurrencyPolicy</code>:</strong> <code>Allow</code> permits overlapping pods when a job outlives its interval; <code>Forbid</code> skips the next scheduled run if the previous pod is still active; <code>Replace</code> terminates the still-running pod and starts the new tick. Data compaction and billing runs should almost always use <code>Forbid</code> combined with a database lease.</li>
  <li><strong><code>startingDeadlineSeconds</code>:</strong> Specifies how many seconds after a missed tick (due to controller downtime) the job may still start. If a job misses more than 100 consecutive ticks—for example, after cluster maintenance—Kubernetes halts scheduling until the deadline configuration is addressed.</li>
  <li><strong><code>successfulJobsHistoryLimit</code>:</strong> Retaining unbounded completed pods clutters etcd and API list queries; cap history to 3–5 completed pods while exporting structured logs and metrics centrally.</li>
</ul>

<h3>Cloudflare Workers &amp; Serverless Edge Cron Triggers</h3>
<p>Serverless runtimes such as Cloudflare Workers and AWS EventBridge Rules invoke scheduled handlers over ephemeral HTTP/event invocations with strict wall-clock execution ceilings. Rather than running a 20-minute batch loop directly inside a cron trigger, keep the cron handler lightweight: enqueue discrete work items into a durable queue or partition table, emit structured telemetry for the tick timestamp, and let consumer workers process items concurrently with automatic dead-letter retries.</p>
`,
  overview:
    'Small syntax differences between 5-field POSIX crontabs, 6-field Quartz schedules, and AWS EventBridge rules often cause silent missed jobs or unexpected bursts in production. This builder validates cron expressions locally in your browser, translates each field into plain English, and previews the next 10 upcoming execution timestamps so you can catch off-by-one schedules before deploying. Use it for Kubernetes CronJobs, GitHub Actions workflows, CI pipelines, and cloud schedulers without guessing day-of-week numbering.',
  quickSteps: [
    'Select the target dialect (POSIX 5-field or Quartz/EventBridge 6-field) matching your scheduler.',
    'Type a cron expression or start from a common preset schedule to populate each field.',
    'Verify the plain-English summary to confirm minute, hour, day-of-month, month, and day-of-week behavior.',
    'Inspect the next 10 calculated run timestamps before copying the expression into your config file.',
  ],
  faqs: [
    {
      question: 'Why does POSIX cron fire on extra days when both day-of-month and day-of-week are set?',
      answer:
        'By POSIX standard Vixie cron rules, if both day-of-month and day-of-week are restricted (neither is *), a date matches if EITHER condition is true (logical OR). Leave one field as * unless you explicitly want both sets of dates.',
    },
    {
      question: 'What is the difference between * and ? in Quartz and AWS EventBridge?',
      answer:
        'In 6-field Quartz and EventBridge expressions, * means "every value" while ? means "no specific value" and is required in either day-of-month or day-of-week so the two calendar fields do not conflict.',
    },
    {
      question: 'Should production Kubernetes and cloud crons use UTC or local timezones?',
      answer:
        'Always prefer UTC for backend batch jobs, billing pipelines, and backups. Local timezones introduce Daylight Saving Time ambiguities where 01:00–02:59 either disappears (skipped job) or occurs twice in one night (duplicate job).',
    },
    {
      question: 'Why does */15 run at 00, 15, 30, 45 instead of 15 minutes after deployment?',
      answer:
        'Cron evaluates wall-clock alignment rather than relative elapsed timers. */15 expands to 0-59/15, matching minutes divisible by 15 on the UTC clock regardless of when the scheduler started.',
    },
    {
      question: 'How does 0 vs 7 behave for Sunday in 5-field POSIX cron?',
      answer:
        'Standard 5-field POSIX cron treats both 0 and 7 as Sunday (with Monday=1 through Saturday=6). When writing ranges like MON-SUN or 1-7, normalizing 7 to 0 ensures Sunday is included cleanly.',
    },
  ],
};
