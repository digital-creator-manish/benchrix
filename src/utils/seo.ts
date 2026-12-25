import type { ToolDefinition } from '../data/tools/types';

const MAX_META_DESCRIPTION = 160;

function truncateAtWord(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  const sliced = text.slice(0, maxLength - 3);
  const lastSpace = sliced.lastIndexOf(' ');
  const trimmed = lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced;
  return `${trimmed.replace(/[,;:.\s]+$/, '')}...`;
}

/**
 * Generates a distinct meta description for /guides/[slug] pages so they never
 * duplicate the paired /tools/[slug] description in search results.
 */
export function buildGuideMetaDescription(
  tool: Pick<ToolDefinition, 'guideTitle' | 'shortName' | 'readingTimeMinutes' | 'faqs'>,
): string {
  const faqCount = tool.faqs.length;
  const suffix = ` ${tool.readingTimeMinutes} min guide for ${tool.shortName} with examples, comparisons, and ${faqCount} FAQs.`;
  const maxHeadline = MAX_META_DESCRIPTION - suffix.length - 1;
  const headline = truncateAtWord(tool.guideTitle.trim(), Math.max(40, maxHeadline)).replace(/\.+$/, '');
  return `${headline}.${suffix}`.slice(0, MAX_META_DESCRIPTION);
}

/**
 * Selects related tools deterministically by shared tags first, then category.
 */
export function getRelatedTools(
  current: ToolDefinition,
  allTools: ToolDefinition[],
  limit = 4,
): ToolDefinition[] {
  const currentTags = new Set(current.tags.map((t) => t.toLowerCase()));

  return allTools
    .filter((candidate) => candidate.slug !== current.slug)
    .map((candidate, index) => {
      let score = 0;
      for (const tag of candidate.tags) {
        if (currentTags.has(tag.toLowerCase())) score += 2;
      }
      if (candidate.category === current.category) score += 1;
      return { candidate, score, index };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, Math.max(0, limit))
    .map((entry) => entry.candidate);
}

/**
 * Returns the newest ISO date string (YYYY-MM-DD) across tool definitions.
 */
export function getLatestLastReviewed(
  tools: Array<Pick<ToolDefinition, 'lastReviewed'>>,
  fallback: string,
): string {
  let latest = fallback;
  for (const tool of tools) {
    if (tool.lastReviewed && tool.lastReviewed > latest) {
      latest = tool.lastReviewed;
    }
  }
  return latest;
}
