import type { ToolDefinition } from './types';

export const diffCheckerTool: ToolDefinition = {
  slug: 'diff-checker',
  title: 'Online Text Diff Checker',
  shortName: 'Diff Checker',
  category: 'Developer',
  executionMode: 'Browser Local',
  tagline: 'Compare two text or code snippets line by line with added and removed highlights.',
  description: 'Free browser-based line diff checker using longest common subsequence comparison with ignore whitespace and ignore case options.',
  readingTimeMinutes: 5,
  tags: ['diff', 'compare', 'text', 'code'],
  lastReviewed: '2026-12-24',
  guideTitle: 'Line-by-Line Text Diffing: How It Works and Practical Tips',
  guideSeoTitle: 'How Line-by-Line Text Diffing Works',
  guideDescription: 'See how LCS line diffing compares configs and code, when to ignore whitespace or case, and when structural JSON diff works better.',
  guideHtml: `
<h2>What a Line Diff Does</h2>
<p>A text diff compares an original snippet against a modified version and reports the smallest set of line additions and removals needed to turn the first into the second. Developers rely on diffs every day when reviewing pull requests, comparing environment configs, inspecting SQL migration output, or checking why a staging response changed relative to production.</p>
<p>This tool runs entirely inside your browser using a longest common subsequence (LCS) algorithm. Nothing you paste is uploaded to a server, so it is safe to compare internal config files, redacted log slices, and draft documentation locally.</p>

<h2>How Longest Common Subsequence (LCS) Diffing Works</h2>
<p>Given two arrays of lines of lengths <code>m</code> and <code>n</code>, LCS finds the longest ordered sequence of lines that appear in both documents without reordering. Lines present in the LCS are marked unchanged. Lines only in the original input are marked removed (<code>-</code>), and lines only in the modified input are marked added (<code>+</code>).</p>
<p>Because comparing very large files requires an <code>m x n</code> table in memory, the utility switches automatically to a fast prefix-and-suffix trim when <code>m * n</code> exceeds 250,000 line pairs. That keeps the browser responsive even on large config exports or log dumps while still highlighting the exact changed block accurately.</p>

<h2>Useful Comparison Options</h2>
<table>
  <thead>
    <tr>
      <th>Option</th>
      <th>What It Normalizes</th>
      <th>When to Enable It</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Exact Match (default)</td>
      <td>Normalizes CRLF (<code>\\r\\n</code>) to LF (<code>\\n</code>) only</td>
      <td>Source code, Python indentation, YAML, Makefiles</td>
    </tr>
    <tr>
      <td>Ignore Whitespace</td>
      <td>Trims leading/trailing spaces and collapses repeated internal spaces</td>
      <td>Reformatted SQL, copied terminal logs, prose drafts</td>
    </tr>
    <tr>
      <td>Ignore Case</td>
      <td>Lowercases lines before comparison</td>
      <td>HTTP headers, SQL keywords, case-insensitive lists</td>
    </tr>
  </tbody>
</table>

<h2>Example: Normalizing Lines Before Comparing</h2>
<p>Here is the exact normalization step used before line comparison runs:</p>
<pre><code>function normalizeLine(line: string, ignoreWhitespace: boolean, ignoreCase: boolean): string {
  let out = line;
  if (ignoreWhitespace) {
    out = out.trim().replace(/\\s+/g, ' ');
  }
  if (ignoreCase) {
    out = out.toLowerCase();
  }
  return out;
}</code></pre>
<p>Even when ignore whitespace or ignore case is enabled, the diff viewer still renders the original unmodified line text from your inputs. That way you can spot real content edits without losing sight of the actual formatting.</p>

<h2>Reading Line Numbers in the Output</h2>
<p>Each output row shows a pair of line numbers formatted as <code>left:right</code>:</p>
<ul>
  <li><strong>Unchanged line:</strong> Both numbers are shown (for example, <code>4:4</code> or <code>4:5</code> if an earlier line was added).</li>
  <li><strong>Removed line (<code>-</code>):</strong> Only the original line number appears (for example, <code>2:</code>).</li>
  <li><strong>Added line (<code>+</code>):</strong> Only the modified line number appears (for example, <code>:3</code>).</li>
</ul>

<h2>When to Use Structural JSON Diff Instead</h2>
<p>Line-by-line text diffs work great for code, Markdown, CSV rows, and config files. However, when comparing two JSON API responses whose keys may be in a different order or formatted with different indentation, a raw text diff flags every reordered key as a change. In that case, use the <a href="/tools/json-formatter">JSON Formatter, Validator &amp; Diff</a> tool's Compare tab, which parses both documents into objects and checks structural equality by key path.</p>

<h2>Common Pitfalls When Comparing Config Files</h2>
<h3>1. Windows vs Unix Line Endings</h3>
<p>Files saved on Windows use <code>\\r\\n</code> (CRLF), whereas Linux and macOS tools use <code>\\n</code> (LF). Naive string comparison reports every line as changed when line endings differ. This checker converts CRLF to LF before splitting lines so cross-platform copies compare cleanly.</p>

<h3>2. Trailing Newlines</h3>
<p>A file ending with a final blank line contains one extra empty element after splitting on <code>\\n</code>. If a diff highlights a single blank line at the very bottom, check whether one snippet includes a trailing newline from copying out of an editor or terminal.</p>

<h3>3. Secrets in Config Comparisons</h3>
<p>Even when comparing files offline inside your browser, be careful before taking screenshots or sharing screen captures of diffs that contain API keys, session cookies, or database passwords. Mask secret values first if you plan to paste the output into a ticket or pull request comment.</p>

<h3>4. Reordered Lines in Lists or Imports</h3>
<p>LCS preserves order, so moving a block of 10 lines from the bottom of a file to the top shows up as 10 deletions and 10 additions. When comparing unsorted lists such as environment variable exports or package lists, sort both inputs first in your editor or terminal (<code>sort</code>) so only genuinely missing or changed entries stand out.</p>

<h3>5. Minified Single-Line Bundles</h3>
<p>Comparing two minified JavaScript or CSS files on one line only tells you that line 1 changed. Format both snippets first (for example with Prettier or the JSON Formatter for JSON payloads) so each statement or key sits on its own line before running a line diff.</p>

<h2>Practical Workflows for Everyday Debugging</h2>
<p>Engineers often use quick browser diffs outside Git when comparing two outputs generated at runtime: a working curl response versus a failing one, a local <code>.env.example</code> versus a server config, or two Terraform plan summaries. Keeping both versions side by side with clear added and removed line counts helps isolate the single changed setting in seconds.</p>
<p>For prose and documentation reviews, toggle Ignore Whitespace on so line wraps do not distract from word edits. When reviewing code that depends on indentation (such as Python, YAML, or Make targets), leave Ignore Whitespace off so accidental tab or spacing shifts remain visible immediately.</p>
<p>Once you spot the difference, use the Swap button if you want to flip which snippet counts as the original baseline before pasting the summary into a review note or bug report. Clearing both panes resets the counters back to zero so you can start the next comparison cleanly.</p>

<h2>Understanding LCS Time and Memory Trade-offs</h2>
<p>A standard dynamic programming table for longest common subsequence stores <code>(m + 1) * (n + 1)</code> integers, where <code>m</code> is the number of lines in the original snippet and <code>n</code> is the number of lines in the modified snippet. For typical snippets of 50 to 400 lines, that takes only a few hundred kilobytes and runs in under 5 milliseconds in modern browsers.</p>
<p>When both documents grow past 500 lines each, allocating a full matrix can briefly freeze the main thread. Using a prefix-and-suffix shortcut skips identical leading and trailing lines immediately, isolating only the changed middle region. Production diff engines such as Myers' diff algorithm optimize this further by searching edit distance diagonals in linear space for common edits.</p>

<h2>Checklist Before Sharing Diff Output</h2>
<ul>
  <li>Confirm no API keys, bearer tokens, or private email addresses appear in unchanged context lines.</li>
  <li>Leave Ignore Whitespace unchecked when reviewing indentation-sensitive formats such as Python, YAML, or Makefiles.</li>
  <li>Format single-line JSON or minified JavaScript before comparing so each key or statement sits on its own line.</li>
</ul>
`,
  overview:
    'Compare two snippets of code, configuration files, logs, or prose side by side using a longest common subsequence (LCS) line diff algorithm directly in your browser. Optional whitespace- and case-insensitive modes make it easy to separate real logic or data changes from reformatting noise. Since comparison happens entirely in client memory with no server uploads, you can safely paste internal configs, SQL migrations, environment templates, or release notes for a quick visual check.',
  quickSteps: [
    'Paste the original baseline text on the left and the modified version on the right.',
    'Toggle ignore whitespace or ignore case options if formatting noise hides meaningful edits.',
    'Scan highlighted additions, removals, and unchanged context lines in the generated diff.',
    'Adjust either input anytime to re-compare immediately without losing your place.',
  ],
  faqs: [
    {
      question: 'Does this diff checker upload my text anywhere?',
      answer: 'No. Every comparison runs locally inside your browser tab with zero network requests and zero storage.',
    },
    {
      question: 'What happens if I paste very large files?',
      answer: 'Inputs where left lines times right lines stay at or below 250,000 use a full LCS diff. Larger inputs switch automatically to a fast prefix/suffix comparison so your browser stays responsive.',
    },
    {
      question: 'Why does ignore whitespace still show my original spaces?',
      answer: 'Whitespace is normalized only during line matching. The output always displays your original text so you can read the real lines clearly.',
    },
    {
      question: 'How does this compare to git diff?',
      answer: 'Both identify minimal line additions and removals. This tool is handy for comparing arbitrary text snippets, configs, or API outputs that are not tracked in Git.',
    },
    {
      question: 'Should I use this for comparing two JSON payloads?',
      answer: 'If key order and indentation match, this works well. If keys may be reordered, use the Compare (Diff) tab in the JSON Formatter for structural comparison.',
    },
  ],
};
