export interface CspDirective {
  directive: string;
  values: string[];
  warnings: string[];
}

export interface SecurityHeaderCheck {
  header: string;
  present: boolean;
  value: string | null;
  status: 'pass' | 'warn' | 'fail';
  recommendation: string;
}

export interface HttpHeaderAudit {
  score: number;
  grade: 'A+' | 'A' | 'B' | 'C' | 'D' | 'F';
  httpsEnforced: boolean;
  checks: SecurityHeaderCheck[];
  cspDirectives: CspDirective[];
  corsHeaders: Record<string, string>;
  cacheHeaders: Record<string, string>;
}

export function parseCspDirectives(cspValue: string): CspDirective[] {
  if (!cspValue.trim()) return [];
  return cspValue
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const tokens = part.split(/\s+/);
      const directive = (tokens[0] ?? '').toLowerCase();
      const values = tokens.slice(1);
      const warnings: string[] = [];

      if (values.includes("'unsafe-inline'")) {
        warnings.push("Contains 'unsafe-inline', weakening XSS protection.");
      }
      if (values.includes("'unsafe-eval'")) {
        warnings.push("Contains 'unsafe-eval', permitting dynamic code evaluation.");
      }
      if (values.includes('*')) {
        warnings.push('Wildcard "*" source allows loading resources from arbitrary origins.');
      }

      return { directive, values, warnings };
    });
}

export function auditHttpHeaders(finalUrl: string, headers: Record<string, string>): HttpHeaderAudit {
  const lowerHeaders: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    lowerHeaders[k.toLowerCase()] = v;
  }

  const httpsEnforced = finalUrl.toLowerCase().startsWith('https://');
  const checks: SecurityHeaderCheck[] = [];
  let points = 0;

  // 1. Strict-Transport-Security (25 pts)
  const hsts = lowerHeaders['strict-transport-security'] ?? null;
  if (!httpsEnforced) {
    checks.push({
      header: 'Strict-Transport-Security',
      present: Boolean(hsts),
      value: hsts,
      status: 'fail',
      recommendation: 'Final destination is plain HTTP; HSTS is ignored over non-HTTPS transports.',
    });
  } else if (!hsts) {
    checks.push({
      header: 'Strict-Transport-Security',
      present: false,
      value: null,
      status: 'fail',
      recommendation: 'Add Strict-Transport-Security: max-age=31536000; includeSubDomains; preload.',
    });
  } else {
    const maxAgeMatch = /max-age=(\d+)/i.exec(hsts);
    const maxAge = maxAgeMatch ? Number(maxAgeMatch[1]) : 0;
    if (maxAge >= 31_536_000) {
      points += 25;
      checks.push({
        header: 'Strict-Transport-Security',
        present: true,
        value: hsts,
        status: 'pass',
        recommendation: 'HSTS max-age meets the 1-year (31536000s) minimum.',
      });
    } else {
      points += 12;
      checks.push({
        header: 'Strict-Transport-Security',
        present: true,
        value: hsts,
        status: 'warn',
        recommendation: `HSTS max-age (${maxAge}s) is below recommended 31536000s.`,
      });
    }
  }

  // 2. Content-Security-Policy (25 pts)
  const csp = lowerHeaders['content-security-policy'] ?? null;
  const cspDirectives = csp ? parseCspDirectives(csp) : [];
  if (!csp) {
    checks.push({
      header: 'Content-Security-Policy',
      present: false,
      value: null,
      status: 'fail',
      recommendation: 'Define a Content-Security-Policy restricting script-src and object-src.',
    });
  } else {
    const hasWarnings = cspDirectives.some((d) => d.warnings.length > 0);
    if (hasWarnings) {
      points += 15;
      checks.push({
        header: 'Content-Security-Policy',
        present: true,
        value: csp,
        status: 'warn',
        recommendation: 'CSP is present, but contains permissive directives (unsafe-inline, unsafe-eval, or *).',
      });
    } else {
      points += 25;
      checks.push({
        header: 'Content-Security-Policy',
        present: true,
        value: csp,
        status: 'pass',
        recommendation: 'Strict CSP directives configured without unsafe script keywords.',
      });
    }
  }

  // 3. X-Content-Type-Options (15 pts)
  const xcto = lowerHeaders['x-content-type-options'] ?? null;
  if (xcto && xcto.toLowerCase().includes('nosniff')) {
    points += 15;
    checks.push({
      header: 'X-Content-Type-Options',
      present: true,
      value: xcto,
      status: 'pass',
      recommendation: 'MIME-type sniffing protection ("nosniff") is enabled.',
    });
  } else {
    checks.push({
      header: 'X-Content-Type-Options',
      present: Boolean(xcto),
      value: xcto,
      status: 'fail',
      recommendation: 'Set X-Content-Type-Options: nosniff.',
    });
  }

  // 4. X-Frame-Options (15 pts) - also pass if CSP frame-ancestors is configured
  const xfo = lowerHeaders['x-frame-options'] ?? null;
  const hasFrameAncestors = cspDirectives.some((d) => d.directive === 'frame-ancestors');
  if ((xfo && /^(deny|sameorigin)$/i.test(xfo.trim())) || hasFrameAncestors) {
    points += 15;
    checks.push({
      header: 'X-Frame-Options',
      present: Boolean(xfo),
      value: xfo ?? 'Covered by CSP frame-ancestors',
      status: 'pass',
      recommendation: 'Clickjacking protection is configured.',
    });
  } else {
    checks.push({
      header: 'X-Frame-Options',
      present: Boolean(xfo),
      value: xfo,
      status: 'warn',
      recommendation: 'Set X-Frame-Options: DENY (or SAMEORIGIN) or CSP frame-ancestors.',
    });
  }

  // 5. Referrer-Policy (10 pts)
  const refPolicy = lowerHeaders['referrer-policy'] ?? null;
  if (refPolicy) {
    points += 10;
    checks.push({
      header: 'Referrer-Policy',
      present: true,
      value: refPolicy,
      status: 'pass',
      recommendation: 'Referrer-Policy controls cross-origin referrer leakage.',
    });
  } else {
    checks.push({
      header: 'Referrer-Policy',
      present: false,
      value: null,
      status: 'warn',
      recommendation: 'Set Referrer-Policy: strict-origin-when-cross-origin.',
    });
  }

  // 6. Permissions-Policy (10 pts)
  const permPolicy = lowerHeaders['permissions-policy'] ?? null;
  if (permPolicy) {
    points += 10;
    checks.push({
      header: 'Permissions-Policy',
      present: true,
      value: permPolicy,
      status: 'pass',
      recommendation: 'Browser feature permissions are explicitly scoped.',
    });
  } else {
    checks.push({
      header: 'Permissions-Policy',
      present: false,
      value: null,
      status: 'warn',
      recommendation: 'Restrict unused browser APIs with Permissions-Policy (e.g., camera=(), microphone=()).',
    });
  }

  const grade: HttpHeaderAudit['grade'] =
    points >= 95 ? 'A+' : points >= 85 ? 'A' : points >= 70 ? 'B' : points >= 50 ? 'C' : points >= 30 ? 'D' : 'F';

  const corsKeys = [
    'access-control-allow-origin',
    'access-control-allow-methods',
    'access-control-allow-headers',
    'access-control-allow-credentials',
    'access-control-expose-headers',
    'access-control-max-age',
  ];
  const corsHeaders: Record<string, string> = {};
  for (const key of corsKeys) {
    if (lowerHeaders[key] !== undefined) corsHeaders[key] = lowerHeaders[key];
  }

  const cacheKeys = ['cache-control', 'etag', 'last-modified', 'vary', 'age', 'cf-cache-status'];
  const cacheHeaders: Record<string, string> = {};
  for (const key of cacheKeys) {
    if (lowerHeaders[key] !== undefined) cacheHeaders[key] = lowerHeaders[key];
  }

  return {
    score: points,
    grade,
    httpsEnforced,
    checks,
    cspDirectives,
    corsHeaders,
    cacheHeaders,
  };
}
