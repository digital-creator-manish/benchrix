/**
 * Typed Cloudflare Workers config read by `@cloudflare/vite-plugin` and `cf deploy`.
 * Keeps production `workers.dev` disabled while enabling PR preview URLs
 * (which Cloudflare marks with `X-Robots-Tag: noindex`), and drops trailing
 * slashes on prerendered static HTML routes so they match `sitemap.xml` and
 * canonical tags with HTTP 200 (no 307 hop).
 */
export default {
  worker: {
    name: 'benchrix',
    compatibilityDate: '2026-12-08',
    compatibilityFlags: ['global_fetch_strictly_public'],
    workersDev: false,
    previewUrls: true,
    domains: ['benchrix.com', 'www.benchrix.com'],
    assets: {
      htmlHandling: 'drop-trailing-slash',
    },
    observability: {
      enabled: true,
      headSamplingRate: 1,
      logs: {
        enabled: true,
        headSamplingRate: 1,
        persist: true,
        invocationLogs: true,
      },
      traces: {
        enabled: false,
      },
    },
  },
};
