import type { APIRoute } from 'astro';
import { LLM_PRICING_CATALOG, LLM_PRICING_UPDATED_AT } from '../../utils/llm-pricing';
import { applyRateLimit, jsonResponse } from '../../utils/api-response';

export const prerender = false;

export const GET: APIRoute = async ({ request }) => {
  const { blockedResponse, rateHeaders } = applyRateLimit(request);
  if (blockedResponse) return blockedResponse;

  return jsonResponse(
    {
      updatedAt: LLM_PRICING_UPDATED_AT,
      models: LLM_PRICING_CATALOG,
    },
    200,
    {
      ...rateHeaders,
      'Cache-Control': 'public, s-maxage=3600',
    },
  );
};
