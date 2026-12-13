import type { APIRoute } from 'astro';
import { applyRateLimit, errorResponse, jsonResponse, parseJsonBody } from '../../utils/api-response';
import { decodeJwt, verifyJwtWithJwk } from '../../utils/jwt';
import { fetchWithLimits, SsrfGuardError } from '../../utils/ssrf-guard';

export const prerender = false;

interface VerifyJwksRequest {
  jwksUrl?: unknown;
  token?: unknown;
}

interface JwkWithKid extends JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
}

export const POST: APIRoute = async ({ request }) => {
  const { blockedResponse, rateHeaders } = applyRateLimit(request);
  if (blockedResponse) return blockedResponse;

  try {
    const body = await parseJsonBody<VerifyJwksRequest>(request);
    if (typeof body.jwksUrl !== 'string' || !body.jwksUrl.trim()) {
      throw new SsrfGuardError('INVALID_URL', 'Request JSON must include a valid "jwksUrl".', 400);
    }

    const fetched = await fetchWithLimits(body.jwksUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    if (fetched.status < 200 || fetched.status >= 300) {
      throw new SsrfGuardError(
        'FETCH_FAILED',
        `JWKS endpoint returned HTTP ${fetched.status} ${fetched.statusText}.`,
        502,
      );
    }

    let jwksPayload: { keys?: unknown };
    try {
      jwksPayload = JSON.parse(fetched.bodyText) as { keys?: unknown };
    } catch {
      throw new SsrfGuardError('FETCH_FAILED', 'JWKS endpoint did not return valid JSON.', 502);
    }

    if (!Array.isArray(jwksPayload.keys)) {
      throw new SsrfGuardError('FETCH_FAILED', 'JWKS response missing "keys" array.', 502);
    }

    const keys = jwksPayload.keys as JwkWithKid[];
    let verification: {
      attempted: boolean;
      verified: boolean;
      matchedKid: string | null;
      alg: string | null;
      reason: string;
    } = {
      attempted: false,
      verified: false,
      matchedKid: null,
      alg: null,
      reason: 'No JWT provided; returned JWKS key set only.',
    };

    if (typeof body.token === 'string' && body.token.trim()) {
      const decoded = decodeJwt(body.token);
      const candidates = decoded.kid
        ? keys.filter((k) => k.kid === decoded.kid)
        : keys.filter((k) => !k.alg || k.alg === decoded.alg);

      if (candidates.length === 0) {
        verification = {
          attempted: true,
          verified: false,
          matchedKid: decoded.kid,
          alg: decoded.alg,
          reason: decoded.kid
            ? `No JWK found in key set matching kid="${decoded.kid}".`
            : `No compatible JWK found for algorithm "${decoded.alg}".`,
        };
      } else {
        let lastReason = 'Signature verification failed against candidate keys.';
        for (const candidate of candidates) {
          try {
            const res = await verifyJwtWithJwk(body.token, candidate);
            lastReason = res.reason;
            if (res.verified) {
              verification = {
                attempted: true,
                verified: true,
                matchedKid: candidate.kid ?? decoded.kid,
                alg: res.alg,
                reason: res.reason,
              };
              break;
            }
          } catch (verifyErr) {
            lastReason = verifyErr instanceof Error ? verifyErr.message : 'JWK import/verify error.';
          }
        }
        if (!verification.verified) {
          verification = {
            attempted: true,
            verified: false,
            matchedKid: decoded.kid,
            alg: decoded.alg,
            reason: lastReason,
          };
        }
      }
    }

    return jsonResponse(
      {
        jwksUrl: fetched.finalUrl,
        keyCount: keys.length,
        keys,
        verification,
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
