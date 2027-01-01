import type { ToolDefinition } from './types';

export const markdownPreviewTool: ToolDefinition = {
  slug: 'markdown-preview',
  title: 'Markdown Preview & HTML Converter',
  shortName: 'Markdown',
  category: 'Developer',
  executionMode: 'Browser Local',
  tagline: 'Write Markdown with a live safe preview, word count, and one-click HTML copy.',
  description: 'Fast browser-based Markdown editor, live preview, reading time estimator, and safe HTML converter with automatic HTML escaping.',
  readingTimeMinutes: 5,
  tags: ['markdown', 'preview', 'html', 'readme'],
  lastReviewed: '2026-12-24',
  guideTitle: 'Writing Clean Markdown and Safely Converting It to HTML',
  guideSeoTitle: 'Clean Markdown & Safe HTML Guide',
  guideDescription: 'Write readable Markdown, escape untrusted HTML safely, block unsafe URL schemes, and keep rendered previews clean across sites.',
  guideHtml: `
<h2>Why Markdown Remains the Default for Developer Docs</h2>
<p>Markdown keeps plain-text documents readable both in raw source files (inside Git diffs, terminal editors, and pull requests) and when rendered as HTML on documentation sites, wikis, and README pages. Unlike binary word processor formats, Markdown stores structure with minimal punctuation: <code>#</code> for headings, <code>-</code> for bullet lists, backticks for code, and brackets for links.</p>
<p>This editor converts Markdown into clean HTML strictly inside your browser as you type. No content leaves your device, and raw HTML tags entered in the editor are escaped automatically so previewing untrusted README files or user drafts never executes embedded scripts.</p>

<h2>Supported Markdown Syntax</h2>
<table>
  <thead>
    <tr>
      <th>Feature</th>
      <th>Markdown Input</th>
      <th>Rendered HTML</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Headings</td>
      <td><code># H1</code> through <code>###### H6</code></td>
      <td><code>&lt;h1&gt;</code> through <code>&lt;h6&gt;</code></td>
    </tr>
    <tr>
      <td>Bold / Italic / Strike</td>
      <td><code>**bold**</code>, <code>*italic*</code>, <code>~~old~~</code></td>
      <td><code>&lt;strong&gt;</code>, <code>&lt;em&gt;</code>, <code>&lt;del&gt;</code></td>
    </tr>
    <tr>
      <td>Inline Code</td>
      <td><code>\`const x = 1\`</code></td>
      <td><code>&lt;code&gt;const x = 1&lt;/code&gt;</code></td>
    </tr>
    <tr>
      <td>Fenced Code Block</td>
      <td>Triple backticks with optional language</td>
      <td><code>&lt;pre&gt;&lt;code class="language-..."&gt;</code></td>
    </tr>
    <tr>
      <td>Links</td>
      <td><code>[Benchrix](https://benchrix.com)</code></td>
      <td>Safe anchor with <code>rel="noopener noreferrer"</code></td>
    </tr>
    <tr>
      <td>Task Lists</td>
      <td><code>- [x] Done</code> / <code>- [ ] Todo</code></td>
      <td>Disabled checkbox list item</td>
    </tr>
    <tr>
      <td>Blockquotes &amp; Rules</td>
      <td><code>&gt; Note</code> and <code>---</code></td>
      <td><code>&lt;blockquote&gt;</code> and <code>&lt;hr /&gt;</code></td>
    </tr>
  </tbody>
</table>

<h2>Security: Escaping Raw HTML and Link Protocols</h2>
<p>Many naive Markdown-to-HTML scripts allow raw <code>&lt;script&gt;</code> tags, inline event handlers (<code>onerror=</code>), or <code>javascript:</code> URLs straight into <code>innerHTML</code>. That turns any pasted comment or README snippet into a cross-site scripting (XSS) vulnerability.</p>
<p>This converter escapes all HTML special characters (<code>&amp;</code>, <code>&lt;</code>, <code>&gt;</code>, <code>"</code>, <code>'</code>) before formatting Markdown tokens, and filters every link destination against an explicit protocol allowlist:</p>
<pre><code>function sanitizeHref(raw: string): string {
  const trimmed = raw.trim();
  if (/^(https?:|mailto:|#|\\/)/i.test(trimmed)) {
    return escapeHtml(trimmed);
  }
  return '#';
}</code></pre>
<p>Any link attempting <code>javascript:</code> or <code>data:</code> is rewritten safely to <code>#</code>. When rendering untrusted Markdown inside your own production apps, always apply either strict HTML escaping like this or a dedicated sanitizer such as DOMPurify after parsing.</p>

<h2>Practical Tips for Readable README Files</h2>
<ul>
  <li><strong>Keep one <code># H1</code> per document:</strong> Use <code>##</code> for main sections and <code>###</code> for subsections so outlines and table-of-contents generators stay clean.</li>
  <li><strong>Always label fenced code blocks:</strong> Adding a language tag such as <code>bash</code>, <code>json</code>, or <code>ts</code> lets GitHub and static site generators highlight syntax accurately.</li>
  <li><strong>Write descriptive link text:</strong> Use <code>[API setup guide](/docs)</code> instead of <code>[click here](/docs)</code> for better scanning and screen-reader clarity.</li>
  <li><strong>Put setup commands near the top:</strong> A new contributor should be able to install dependencies, run tests, and start the dev server within the first screen of a README.</li>
  <li><strong>Leave blank lines around blocks:</strong> Always separate headings, code fences, and lists from surrounding paragraphs with a blank line so different Markdown parsers (GitHub, GitLab, Astro, Pandoc) render identical HTML.</li>
</ul>

<h2>Word Count and Reading Time Estimation</h2>
<p>The live stats bar counts whitespace-separated words, total characters, and estimated reading time using a 220-words-per-minute baseline. It is useful when drafting release notes, blog posts, pull request descriptions, or technical guides with target length guidelines.</p>
<p>Click <strong>Copy HTML</strong> whenever you want to paste the generated markup directly into an email template, static HTML page, CMS editor, or documentation component. Keep your original Markdown in version control so future edits remain easy to review in Git diffs.</p>

<h2>Common Markdown Formatting Mistakes</h2>
<h3>1. Missing Space After <code>#</code></h3>
<p>Writing <code>#Heading</code> without a space renders literal text on strict CommonMark parsers. Always include a space between the hash marks and the heading text (<code># Heading</code>).</p>

<h3>2. Unclosed Fenced Code Blocks</h3>
<p>If a closing triple-backtick fence is forgotten, every following paragraph turns into monospace code. Check the live preview immediately when pasting terminal output that itself contains backticks.</p>

<h3>3. Spaces Inside Link Syntax</h3>
<p>Putting a space between the closing bracket and opening parenthesis (<code>[label] (url)</code>) breaks the link. Keep <code>](</code> touching with no whitespace between them.</p>

<h3>4. Mixing Underscores Inside Identifiers</h3>
<p>Variable names like <code>max_retry_count</code> contain underscores inside a word. Always wrap code identifiers, file paths, and environment variables in inline backticks so they render cleanly as code rather than italicized text.</p>

<h2>CommonMark vs GitHub Flavored Markdown (GFM)</h2>
<p>Original Markdown lacked a formal specification, so different parsers handled edge cases like nested lists, emphasis inside words, and tables differently. CommonMark standardized core block and inline rules, while GitHub Flavored Markdown (GFM) added practical extensions used widely in engineering workflows: task list checkboxes (<code>- [x]</code>), strikethrough (<code>~~text~~</code>), fenced code blocks with language tags, and tables.</p>
<p>When writing documentation that may be rendered in multiple places—such as a repository README viewed on GitHub, copied into npm package pages, and parsed by a static site generator—sticking to standard CommonMark plus widely supported GFM features avoids layout surprises across platforms.</p>

<h2>Structuring Pull Requests and Changelogs</h2>
<p>Short, scannable Markdown makes code reviews noticeably faster. Start pull request descriptions with a one-sentence summary of what changed and why, follow with a bulleted list of key edits, and finish with exact test or build verification commands and pass/fail results. Using task lists for remaining follow-ups keeps reviewers aligned without hiding open items inside long paragraphs.</p>
<p>For release notes and changelogs, group updates consistently under <code>Added</code>, <code>Changed</code>, and <code>Fixed</code> subheadings using <code>##</code> headings. Put exact config keys, CLI flags, and file paths inside inline code ticks so readers can scan breaking changes immediately.</p>

<h2>Accessibility Tips for Markdown Documents</h2>
<ul>
  <li><strong>Keep heading levels sequential:</strong> Never skip from <code>#</code> directly to <code>####</code> just to make text look smaller. Screen readers rely on logical heading order to navigate long documents.</li>
  <li><strong>Avoid using bold text as headings:</strong> Use real <code>##</code> or <code>###</code> headings so anchor links and keyboard navigation work properly.</li>
  <li><strong>Include text context around code blocks:</strong> Briefly state what a command does and where it should be run so readers copying snippets know what to expect.</li>
  <li><strong>Keep lines concise and paragraphs short:</strong> Three to four sentences per paragraph reads much better on both desktop documentation layouts and mobile screens.</li>
  <li><strong>Escape special characters cleanly:</strong> If you need a literal asterisk, bracket, or backtick outside code spans, prefix it with a backslash so the parser treats it as plain text.</li>
</ul>

<h2>Embedding Output Safely in Static Sites and Emails</h2>
<p>After verifying the formatting in the live preview pane, click <strong>Copy HTML</strong> to export the clean, escaped markup. Because every heading, list, paragraph, blockquote, and fenced code block uses standard semantic HTML elements without inline CSS, the exported markup drops cleanly into Tailwind Typography (<code>prose</code>), Astro pages, documentation layouts, or custom email templates with predictable styling.</p>
<p>Keep the original Markdown source in version control alongside your site or repository. Whenever requirements change, edit the Markdown source, re-check the live preview, and regenerate the HTML output rather than hand-editing nested tags directly.</p>
`,
  overview:
    'Draft READMEs, changelogs, pull request descriptions, and technical docs with a side-by-side live Markdown preview, reading time estimate, and safe HTML export. The renderer escapes raw HTML automatically so untrusted snippets cannot inject scripts during preview, and everything processes inside your browser tab without storing drafts anywhere. It is a fast scratchpad when you want clean typography feedback and ready-to-paste HTML output without opening a full IDE.',
  quickSteps: [
    'Write or paste Markdown content into the source pane, including headings, lists, tables, links, or fenced code blocks.',
    'Preview the rendered formatting and check live word count and estimated reading time stats.',
    'Verify links and code fences appear as expected before publishing to GitHub, docs, or a CMS.',
    'Switch to the HTML view to copy escaped, clean HTML output when needed.',
  ],
  faqs: [
    {
      question: 'Does this Markdown previewer send text to a server?',
      answer: 'No. Markdown parsing, HTML conversion, and word counts all run locally in your browser with zero uploads.',
    },
    {
      question: 'Why are raw HTML tags shown as plain text in the preview?',
      answer: 'All HTML characters are escaped before rendering to prevent cross-site scripting (XSS) when previewing untrusted Markdown snippets.',
    },
    {
      question: 'Are unsafe link URLs like javascript: blocked?',
      answer: 'Yes. Only http:, https:, mailto:, relative paths starting with /, and # anchors are allowed. Other schemes are replaced with #.',
    },
    {
      question: 'Does the converter support task lists and strikethrough?',
      answer: 'Yes. Standard headings, bold, italic, strikethrough, inline code, fenced code blocks, links, blockquotes, lists, task lists, and horizontal rules are supported.',
    },
    {
      question: 'Can I copy the generated HTML directly?',
      answer: 'Yes. Click Copy HTML above the editor to copy the escaped HTML output to your clipboard.',
    },
  ],
};
