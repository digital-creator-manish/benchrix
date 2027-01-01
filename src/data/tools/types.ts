import type { FaqItem } from '../../components/FaqSection.astro';

export type ToolCategory = 'Developer' | 'AI & LLM' | 'Security';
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
  guideSeoTitle?: string;
  guideDescription?: string;
  guideHtml: string;
  overview: string;
  quickSteps: string[];
  faqs: FaqItem[];
}
