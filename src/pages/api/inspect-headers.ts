import type { APIRoute } from 'astro';
import { applyRateLimit, errorResponse, jsonResponse, parseJsonBody } from '../../utils/api-response';
import { auditHttpHeaders } from '../../utils/http-headers';
import { fetchWithLimits, SsrfGuardError } from '../../utils/ssrf-guard';

export const prerender = false;

interface InspectHeadersRequest {
  url?: unknown;
}

export const POST: APIRoute = async ({ request }) => {
  const { blockedResponse, rateHeaders } = applyRateLimit(request);
  if (blockedResponse) return blockedResponse;

  try {
    const body = await parseJsonBody<InspectHeadersRequest>(request);
    if (typeof body.url !== 'string' || !body.url.trim()) {
      throw new SsrfGuardError('INVALID_URL', 'Request JSON must include a non-empty "url" string.', 400);
    }

    const fetched = await fetchWithLimits(body.url, { method: 'GET' });
    const audit = auditHttpHeaders(fetched.finalUrl, fetched.headers);

    return jsonResponse(
      {
        initialUrl: fetched.initialUrl,
        finalUrl: fetched.finalUrl,
        status: fetched.status,
        statusText: fetched.statusText,
        totalDurationMs: fetched.totalDurationMs,
        bodyBytes: fetched.bodyBytes,
        resolvedIps: fetched.resolvedIps,
        redirects: fetched.redirects,
        headers: fetched.headers,
        rawHeaders: fetched.rawHeaders,
        audit,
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
