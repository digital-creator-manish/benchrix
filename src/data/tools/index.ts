import type { ToolDefinition, ToolCategory } from './types';
import { llmTokenCostCalculatorTool } from './llm-token-cost-calculator';
import { dnsEmailAuthCheckerTool } from './dns-email-auth-checker';
import { httpHeaderInspectorTool } from './http-header-inspector';
import { jwtDecoderVerifierTool } from './jwt-decoder-verifier';
import { metaSchemaValidatorTool } from './meta-schema-validator';
import { jsonToTypescriptTool } from './json-to-typescript';
import { cronExpressionBuilderTool } from './cron-expression-builder';
import { regexTesterTool } from './regex-tester';

export type { ToolDefinition, ToolCategory, ExecutionMode } from './types';

export const ALL_TOOLS: ToolDefinition[] = [
  llmTokenCostCalculatorTool,
  dnsEmailAuthCheckerTool,
  httpHeaderInspectorTool,
  jwtDecoderVerifierTool,
  metaSchemaValidatorTool,
  jsonToTypescriptTool,
  cronExpressionBuilderTool,
  regexTesterTool,
];

export const TOOL_CATEGORIES: ToolCategory[] = [
  'AI & LLM',
  'Network & Security',
  'Web & SEO',
  'Developer Core',
];

export function getToolBySlug(slug: string): ToolDefinition | undefined {
  return ALL_TOOLS.find((tool) => tool.slug === slug);
}
