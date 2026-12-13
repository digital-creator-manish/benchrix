import type { APIRoute } from 'astro';
import { applyRateLimit, errorResponse, jsonResponse, parseJsonBody } from '../../utils/api-response';
import { inspectDomainDnsAndEmailAuth } from '../../utils/dns-auth';
import { SsrfGuardError } from '../../utils/ssrf-guard';

export const prerender = false;

interface DnsLookupRequest {
  domain?: unknown;
  dkimSelector?: unknown;
}

export const POST: APIRoute = async ({ request }) => {
  const { blockedResponse, rateHeaders } = applyRateLimit(request);
  if (blockedResponse) return blockedResponse;

  try {
    const body = await parseJsonBody<DnsLookupRequest>(request);
    if (typeof body.domain !== 'string' || !body.domain.trim()) {
      throw new SsrfGuardError('INVALID_URL', 'Request JSON must include a non-empty "domain" string.', 400);
    }
    const selector = typeof body.dkimSelector === 'string' ? body.dkimSelector : undefined;
    const result = await inspectDomainDnsAndEmailAuth(body.domain, selector);

    return jsonResponse(result, 200, {
      ...rateHeaders,
      'Cache-Control': 'public, s-maxage=300',
    });
  } catch (err) {
    return errorResponse(err, rateHeaders);
  }
};
