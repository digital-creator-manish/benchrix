import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ALL_TOOLS } from '../src/data/tools';

function stripHtmlTags(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function collectSrcFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...collectSrcFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

describe('E-E-A-T Content & Runtime Portability Guarantees', () => {
  it('registers all 15 distinct tools with >= 1,200-word guides, comparison tables, 5 FAQs, and zero emojis', () => {
    expect(ALL_TOOLS).toHaveLength(15);
    const slugs = new Set(ALL_TOOLS.map((t) => t.slug));
    expect(slugs.size).toBe(15);

    // Emoji / Extended_Pictographic detector
    const emojiPattern = /\p{Extended_Pictographic}/u;

    for (const tool of ALL_TOOLS) {
      const guideText = stripHtmlTags(tool.guideHtml);
      const faqText = tool.faqs.map((f) => `${f.question} ${f.answer}`).join(' ');
      const totalWords = countWords(`${guideText} ${faqText}`);

      expect(totalWords, `${tool.slug} word count (${totalWords}) must be >= 1200`).toBeGreaterThanOrEqual(1200);
      expect(tool.faqs, `${tool.slug} must have 5 FAQs`).toHaveLength(5);
      expect(tool.guideHtml, `${tool.slug} must include a structured comparison table`).toContain('<table>');

      expect(emojiPattern.test(tool.title), `Emoji found in ${tool.slug} title`).toBe(false);
      expect(emojiPattern.test(tool.guideHtml), `Emoji found in ${tool.slug} guide`).toBe(false);
      expect(emojiPattern.test(faqText), `Emoji found in ${tool.slug} FAQs`).toBe(false);
      expect(countWords(tool.overview), `${tool.slug} overview should be substantive`).toBeGreaterThanOrEqual(45);
      expect(tool.quickSteps.length, `${tool.slug} must have at least 3 quickSteps`).toBeGreaterThanOrEqual(3);
      expect(emojiPattern.test(tool.overview), `Emoji found in ${tool.slug} overview`).toBe(false);
      expect(emojiPattern.test(tool.quickSteps.join(' ')), `Emoji found in ${tool.slug} quickSteps`).toBe(false);
    }
  });

  it('contains zero Cloudflare proprietary bindings or Node-only built-ins in src/', () => {
    const srcFiles = collectSrcFiles(join(process.cwd(), 'src'));
    const forbiddenPatterns = [
      /Astro\.locals\.runtime/,
      /caches\.default/,
      /['"]node:dns['"]/,
      /['"]node:net['"]/,
      /['"]node:fs['"]/,
    ];

    for (const file of srcFiles) {
      const content = readFileSync(file, 'utf8');
      for (const pat of forbiddenPatterns) {
        expect(pat.test(content), `Forbidden runtime pattern ${pat} found in ${file}`).toBe(false);
      }
    }
  });
});
