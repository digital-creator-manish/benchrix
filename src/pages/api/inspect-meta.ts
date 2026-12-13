import type { APIRoute } from 'astro';
import { applyRateLimit, errorResponse, jsonResponse, parseJsonBody } from '../../utils/api-response';
import { parseHtmlMetaAndSchema } from '../../utils/meta-schema';
import { fetchWithLimits, SsrfGuardError } from '../../utils/ssrf-guard';

export const prerender = false;

interface InspectMetaRequest {
  url?: unknown;
}

export const POST: APIRoute = async ({ request }) => {
  const { blockedResponse, rateHeaders } = applyRateLimit(request);
  if (blockedResponse) return blockedResponse;

  try {
    const body = await parseJsonBody<InspectMetaRequest>(request);
    if (typeof body.url !== 'string' || !body.url.trim()) {
      throw new SsrfGuardError('INVALID_URL', 'Request JSON must include a non-empty "url" string.', 400);
    }

    const fetched = await fetchWithLimits(body.url, {
      method: 'GET',
      headers: { Accept: 'text/html,application/xhtml+xml' },
    });

    const xRobotsTag = fetched.headers['x-robots-tag'] ?? null;
    const parsed = parseHtmlMetaAndSchema(fetched.bodyText, xRobotsTag);

    return jsonResponse(
      {
        initialUrl: fetched.initialUrl,
        finalUrl: fetched.finalUrl,
        status: fetched.status,
        bodyBytes: fetched.bodyBytes,
        totalDurationMs: fetched.totalDurationMs,
        ...parsed,
      },
      200,
      {
        ...rateHeaders,
        'Cache-Control': 'no-store',
      },
    );
  } catch (err) {
    return errorResponse(err, rateHeaders);
  }
};
