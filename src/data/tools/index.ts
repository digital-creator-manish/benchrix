import type { ToolDefinition, ToolCategory } from './types';
import { jsonFormatterTool } from './json-formatter';
import { base64UrlEncoderTool } from './base64-url-encoder';
import { timestampConverterTool } from './timestamp-converter';
import { uuidHashGeneratorTool } from './uuid-hash-generator';
import { jsonToTypescriptTool } from './json-to-typescript';
import { cronExpressionBuilderTool } from './cron-expression-builder';
import { regexTesterTool } from './regex-tester';
import { jwtDecoderVerifierTool } from './jwt-decoder-verifier';
import { llmTokenCostCalculatorTool } from './llm-token-cost-calculator';
import { diffCheckerTool } from './diff-checker';
import { colorContrastCheckerTool } from './color-contrast-checker';
import { markdownPreviewTool } from './markdown-preview';
import { yamlJsonConverterTool } from './yaml-json-converter';
import { urlParserEditorTool } from './url-parser-editor';
import { sqlFormatterTool } from './sql-formatter';

export type { ToolDefinition, ToolCategory, ExecutionMode } from './types';

export const ALL_TOOLS: ToolDefinition[] = [
  jsonFormatterTool,
  base64UrlEncoderTool,
  timestampConverterTool,
  uuidHashGeneratorTool,
  jwtDecoderVerifierTool,
  jsonToTypescriptTool,
  cronExpressionBuilderTool,
  regexTesterTool,
  llmTokenCostCalculatorTool,
  diffCheckerTool,
  colorContrastCheckerTool,
  markdownPreviewTool,
  yamlJsonConverterTool,
  urlParserEditorTool,
  sqlFormatterTool,
];

export const TOOL_CATEGORIES: ToolCategory[] = [
  'Developer',
  'Security',
  'AI & LLM',
];

export function getToolBySlug(slug: string): ToolDefinition | undefined {
  return ALL_TOOLS.find((tool) => tool.slug === slug);
}

export const TOOL_NAV_LABELS: Record<string, string> = {
  'json-formatter': 'JSON',
  'base64-url-encoder': 'Base64 / URL',
  'timestamp-converter': 'Timestamp',
  'uuid-hash-generator': 'UUID / Hash',
  'jwt-decoder-verifier': 'JWT',
  'json-to-typescript': 'JSON to TS',
  'cron-expression-builder': 'Cron',
  'regex-tester': 'Regex',
  'llm-token-cost-calculator': 'LLM Cost',
  'diff-checker': 'Diff',
  'color-contrast-checker': 'Contrast',
  'markdown-preview': 'Markdown',
  'yaml-json-converter': 'YAML / JSON',
  'url-parser-editor': 'URL Editor',
  'sql-formatter': 'SQL',
};
