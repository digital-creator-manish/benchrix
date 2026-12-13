import type { FaqItem } from '../../components/FaqSection.astro';

export type ToolCategory = 'AI & LLM' | 'Network & Security' | 'Web & SEO' | 'Developer Core';
export type ExecutionMode = 'Hybrid Edge API' | 'Browser Local';

export interface ToolDefinition {
  slug: string;
  title: string;
  shortName: string;
  category: ToolCategory;
  executionMode: ExecutionMode;
  tagline: string;
  description: string;
  readingTimeMinutes: number;
  tags: string[];
  lastReviewed: string;
  guideTitle: string;
  guideHtml: string;
  faqs: FaqItem[];
}
