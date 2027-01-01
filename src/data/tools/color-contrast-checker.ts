import type { ToolDefinition } from './types';

export const colorContrastCheckerTool: ToolDefinition = {
  slug: 'color-contrast-checker',
  title: 'Color Converter & Contrast Checker',
  shortName: 'Color & Contrast',
  category: 'Developer',
  executionMode: 'Browser Local',
  tagline: 'Convert HEX, RGB, and HSL colors and check WCAG AA/AAA text contrast ratios.',
  description: 'Client-side HEX, RGB, and HSL color converter with live preview and exact WCAG 2.1 contrast ratio checks for normal and large text.',
  readingTimeMinutes: 5,
  tags: ['color', 'contrast', 'wcag', 'hex'],
  lastReviewed: '2026-12-24',
  guideTitle: 'Color Formats and WCAG 2.1 Contrast Ratios Explained',
  guideSeoTitle: 'Color Formats & WCAG Contrast Guide',
  guideDescription: 'Understand HEX, RGB, and HSL conversions, WCAG 2.1 AA/AAA luminance formulas, and practical contrast checks for light and dark UIs.',
  guideHtml: `
<h2>How WCAG Contrast Ratios Are Calculated</h2>
<p>The Web Content Accessibility Guidelines (WCAG 2.1) measure text readability using a contrast ratio between the relative luminance of the foreground color (<code>L1</code>, lighter) and background color (<code>L2</code>, darker). The formula is <code>(L1 + 0.05) / (L2 + 0.05)</code>, producing a ratio from <code>1:1</code> (identical colors, unreadable) up to <code>21:1</code> (pure black on pure white).</p>
<p>Because human eyes do not perceive red, green, and blue brightness equally, relative luminance weights the three linearized sRGB channels differently: <code>0.2126 * R + 0.7152 * G + 0.0722 * B</code>. Green contributes the most perceived brightness, while blue contributes the least. That is why a medium blue background often needs white text while a medium yellow or green background needs dark text.</p>

<h2>WCAG AA and AAA Thresholds</h2>
<table>
  <thead>
    <tr>
      <th>Level &amp; Text Size</th>
      <th>Minimum Ratio</th>
      <th>Applies To</th>
      <th>Example</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>AA Normal Text</td>
      <td><code>4.5:1</code></td>
      <td>Body copy, labels, links, inputs, table cells</td>
      <td><code>#0F172A</code> on <code>#F8FAFC</code></td>
    </tr>
    <tr>
      <td>AA Large Text</td>
      <td><code>3.0:1</code></td>
      <td>Text at 24px+ regular or 18.67px+ bold (18pt / 14pt bold)</td>
      <td>Section headings, hero titles</td>
    </tr>
    <tr>
      <td>AAA Normal Text</td>
      <td><code>7.0:1</code></td>
      <td>Enhanced readability for dense docs or low-vision users</td>
      <td>High-contrast dark-on-light prose</td>
    </tr>
    <tr>
      <td>AAA Large Text</td>
      <td><code>4.5:1</code></td>
      <td>Enhanced readability for large display headings</td>
      <td><code>#FFFFFF</code> on <code>#0F766E</code></td>
    </tr>
  </tbody>
</table>

<h2>Reference Implementation in TypeScript</h2>
<p>The exact WCAG luminance function takes standard 8-bit sRGB channels (<code>0-255</code>) and converts them to linear light before weighting:</p>
<pre><code>export function relativeLuminance(r: number, g: number, b: number): number {
  const linearize = (channel: number) =&gt; {
    const s = channel / 255;
    return s &lt;= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

export function contrastRatio(l1: number, l2: number): number {
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}</code></pre>

<h2>Choosing Between HEX, RGB, and HSL</h2>
<ul>
  <li><strong>HEX (<code>#0F766E</code>):</strong> Compact and easy to copy into design specs, Tailwind configs, and CSS tokens. Supports 3-digit shorthand (<code>#FFF</code>) and 6-digit full notation.</li>
  <li><strong>RGB (<code>rgb(15, 118, 110)</code>):</strong> Maps directly to monitor subpixels and matches Canvas/WebGL APIs and programmatic color blending.</li>
  <li><strong>HSL (<code>hsl(175, 77%, 26%)</code>):</strong> Easiest for humans to adjust intentionally. Keep hue (<code>H</code>) fixed and adjust lightness (<code>L</code>) to build accessible hover states and tonal shades without shifting color temperature.</li>
</ul>

<h2>Dark Mode Contrast Mistakes to Avoid</h2>
<h3>1. Dim Gray Secondary Text</h3>
<p>A common dark mode bug is pairing dark muted gray text (such as <code>#6B7280</code>) with a charcoal card (<code>#181B1F</code>). Even though it looks subtle on a bright studio monitor, contrast falls below <code>4:1</code> and becomes hard to read in daylight. Stepping secondary text up to a light slate like <code>#CBD5E1</code> keeps the hierarchy calm while keeping contrast comfortably above <code>7:1</code>.</p>

<h3>2. Faint Borders and Disabled-Looking Buttons</h3>
<p>WCAG 2.1 also covers non-text UI components: interactive input borders, focus rings, and icon buttons should remain clearly visible against surrounding surfaces (aim for <code>3:1</code> where borders define control boundaries). Stepping dark-mode surface borders slightly lighter than the card fill makes forms much easier to scan.</p>

<h3>3. Pure White Text on Pure Black</h3>
<p>Pure <code>#FFFFFF</code> on pure <code>#000000</code> hits <code>21:1</code> contrast, which can cause mild halation (glow blur) for readers with astigmatism on OLED screens. Soft off-black canvases (<code>#0F1419</code>) paired with crisp off-white ink (<code>#F8FAFC</code>) still exceed <code>16:1</code> while feeling gentler on the eyes during long sessions.</p>

<h3>4. Relying on Color Alone for Status</h3>
<p>Pass, warning, and error states should never rely solely on green, amber, or red fills. Pair status colors with text labels (<code>PASS</code>, <code>FAIL</code>), icons, or distinct borders so color-blind users can read every result immediately without guessing.</p>

<h2>Quick Workflow for Checking Design Tokens</h2>
<p>Start with your primary button color as the background and test white (<code>#FFFFFF</code>) or near-black (<code>#0F172A</code>) text against it using the Swap Colors button. If white text misses <code>4.5:1</code>, darken the background slightly by reducing the <code>L</code> value in HSL until AA Normal turns green. Repeat the check for both light mode and dark mode token pairs before shipping a new component or theme update.</p>
<p>To check body text readability in practice, paste your foreground and background tokens above and inspect both lines inside the live preview box: a bold heading checks the large-text threshold, while the paragraph beneath reflects everyday labels, paragraphs, and table cells. Even a small adjustment of 5 to 10 lightness points in HSL is usually enough to turn a borderline <code>3.8:1</code> pairing into a crisp, compliant <code>4.8:1</code> without losing the visual feel of your brand color.</p>
<p>Remember that translucent colors (using alpha opacity such as <code>rgba()</code> or <code>/50</code> Tailwind modifiers) blend with whatever sits behind them. Always test the final rendered color on top of the actual surface, especially inside modals, sticky headers, and tinted hero banners.</p>

<h2>Color Picker vs Text Input Tips</h2>
<p>Paste any valid CSS shorthand or full color string directly into either field, including 3-digit HEX (<code>#0F7</code>), 6-digit HEX (<code>#0F766E</code>), RGB (<code>rgb(15, 118, 110)</code>), or HSL (<code>hsl(175, 77%, 26%)</code>). The tool converts between all three formats immediately underneath each input so you can copy whichever format matches your stylesheet, CSS variables, or Figma handoff.</p>
<p>If an entered string is incomplete while typing, the previous valid preview stays steady and an inline error message explains the accepted format. That avoids flickering colors while editing HEX codes character by character.</p>

<h2>Quick Reference: Readable Pairing Guidelines</h2>
<ul>
  <li><strong>Body text and links:</strong> Always target <code>4.5:1</code> minimum across both light and dark themes.</li>
  <li><strong>Buttons and badges:</strong> Check the exact label text color against the filled button background, including hover and focus states.</li>
  <li><strong>Form inputs and placeholders:</strong> Avoid faint gray placeholders below <code>4.5:1</code> if they convey required formatting hints.</li>
  <li><strong>Code blocks and syntax highlights:</strong> Test comments, keywords, and strings separately against your dark code background so nothing disappears.</li>
  <li><strong>Keyboard focus rings:</strong> Verify focus outlines stand out clearly from both the control itself and the surface behind it.</li>
</ul>

<h2>Testing Both Light and Dark Themes</h2>
<p>A palette that looks crisp in light mode frequently loses clarity when inverted into dark mode. Save your primary canvas, surface, border, body ink, and muted ink tokens and run each pair through this checker whenever introducing a new theme or updating accent shades. Checking both themes side by side catches weak contrast early before users report eye strain or unreadable controls.</p>
`,
  overview:
    'Verify foreground and background readability against WCAG 2.1 AA and AAA thresholds while converting between HEX, RGB, and HSL color notations in one workspace. The calculator computes exact relative luminance ratios for both normal body text and large display text or UI components, helping designers and frontend engineers catch low-contrast pairings before shipping CSS. Because color math runs strictly inside your browser, previews update immediately as you tweak lightness, saturation, or hex codes.',
  quickSteps: [
    'Enter foreground and background colors in HEX, RGB, or HSL format or adjust them with the color controls.',
    'Check the calculated WCAG 2.1 contrast ratio against AA and AAA pass badges for normal and large text.',
    'Inspect the live sample preview to verify legibility across body copy and heading sizes.',
    'Copy the converted HEX, RGB, or HSL values directly into your stylesheet or design tokens.',
  ],
  faqs: [
    {
      question: 'Which color formats can I paste into this tool?',
      answer: 'You can enter 3-digit or 6-digit HEX codes (with or without #), rgb(r, g, b), or hsl(h, s%, l%), or use the built-in color picker.',
    },
    {
      question: 'What contrast ratio should normal body text meet?',
      answer: 'Aim for at least 4.5:1 (WCAG AA Normal). For enhanced readability in long-form docs or dense dashboards, 7.0:1 meets WCAG AAA Normal.',
    },
    {
      question: 'What counts as large text in WCAG 2.1?',
      answer: 'Text that is at least 24px regular weight or 18.67px bold (18pt regular or 14pt bold). Large text requires 3.0:1 for AA and 4.5:1 for AAA.',
    },
    {
      question: 'Why does changing the color picker update the input to uppercase HEX?',
      answer: 'Native HTML color inputs always emit 6-digit HEX values. The converted RGB and HSL equivalents are shown right underneath each field.',
    },
    {
      question: 'Are transparency or alpha channels supported?',
      answer: 'This checker evaluates opaque sRGB colors. If you use semi-transparent overlays, sample the final composited color against the underlying surface first.',
    },
  ],
};
