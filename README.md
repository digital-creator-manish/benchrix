# Benchrix

Production hybrid developer and AI diagnostic utility web application built with **Astro**, **TypeScript (`strict: true`)**, **Tailwind CSS**, and **`@astrojs/cloudflare` (`output: 'server'`)**.

## Architecture & Runtime Portability

- **Hybrid Rendering:** Static informational, index, and legal routes (`/about`, `/contact`, `/privacy-policy`, `/terms`, `/disclaimer`, `/guides`) declare `export const prerender = true` so they serve directly from CDN cache. Interactive diagnostic routes (`/`, `/tools`, `/tools/*`) and API handlers (`/api/*`) execute dynamically on the edge.
- **Zero Vendor Lock-In:** All server routes, API handlers, and utilities strictly use standard Web APIs (`fetch`, `Request`, `Response`, `URL`, `AbortSignal`, Web Crypto `crypto.subtle`). No Cloudflare-proprietary bindings (`Astro.locals.runtime`, KV, D1, R2, `caches.default`) or Node-only built-ins (`node:dns`, `node:net`, `node:fs`) exist in `src/`.
- **Local Cloudflare Emulation:** `@astrojs/cloudflare` v15 integrates `@cloudflare/vite-plugin` natively for local Workers runtime emulation (replacing the legacy `platformProxy` option from older adapter versions).
- **SSRF & Edge Abuse Defense (`src/utils/ssrf-guard.ts`, `src/utils/rate-limit.ts`):**
  - Enforces `http:` / `https:` allowlist and rejects embedded credentials (`user:pass@host`).
  - Blocks `localhost`, `*.localhost`, `*.local`, `*.internal`, `*.arpa`, non-standard numeric IP encodings (decimal, hex, octal, shorthand), and private/reserved IPv4 & IPv6 CIDRs (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `100.64.0.0/10`, `169.254.0.0/16`, `fc00::/7`, `fe80::/10`, `::1`, IPv4-mapped `::ffff:*`).
  - Pre-flight DNS-over-HTTPS resolution (`https://cloudflare-dns.com/dns-query`) validates all returned `A`/`AAAA` records before issuing outbound requests.
  - `fetchWithLimits` enforces `redirect: 'manual'` (up to 5 re-validated hops), `AbortSignal.timeout(5000)`, a 512 KB streaming response cap, and `BenchrixBot/1.0 (+https://benchrix.com/about)` User-Agent identification.
  - Sliding-window rate limiter (`30 req/min` per IP) resolves client IP via `CF-Connecting-IP -> X-Forwarded-For -> X-Real-IP -> 'unknown'`.

## Local Development & Verification

```bash
npm install
npm run dev
npx astro check
npm test
npm run build
```

## Pre-Launch & Environment-Based Google AdSense Setup

1. By default, when `PUBLIC_ADSENSE_PUBLISHER_ID` is unset, `src/config/site.ts` falls back to `"ca-pub-0000000000000000"` during pre-launch review:
   - `src/components/AdSlot.astro` renders nothing (no empty placeholder boxes).
   - `src/layouts/BaseLayout.astro` omits the external `adsbygoogle.js` script.
2. To enable AdSense without hardcoding your publisher ID in git:
   - **Local dev:** copy `.env.example` to `.env` and set `PUBLIC_ADSENSE_PUBLISHER_ID=ca-pub-XXXXXXXXXXXXXXXX`.
   - **Cloudflare Workers:** add `PUBLIC_ADSENSE_PUBLISHER_ID` under **Settings -> Build -> Build variables and secrets** (accepts `ca-pub-...`, `pub-...`, or the numeric ID; `src/pages/ads.txt.ts` automatically strips `ca-` for `/ads.txt`).
   - Once AdSense approves ad units, supply your slot IDs to `<AdSlot format="banner" slotId="..." />` and `<AdSlot format="rectangle" slotId="..." />`. Explicit `min-h-[90px]` and `min-h-[250px]` containers prevent Cumulative Layout Shift (CLS).

## Migrating to a Node.js VPS (`@astrojs/node`)

Because `src/` uses zero Cloudflare bindings, migrating from Cloudflare Pages/Workers to a Node.js VPS requires only swapping the Astro adapter:

1. Replace the adapter package:
   ```bash
   npm uninstall @astrojs/cloudflare
   npm install @astrojs/node
   ```
2. Update `astro.config.mjs`:
   ```js
   // @ts-check
   import { defineConfig } from 'astro/config';
   import node from '@astrojs/node';
   import tailwindcss from '@tailwindcss/vite';

   export default defineConfig({
     site: 'https://benchrix.com',
     output: 'server',
     adapter: node({
       mode: 'standalone',
     }),
     vite: {
       plugins: [tailwindcss()],
     },
   });
   ```
3. Build and start the standalone Node server behind Nginx/Caddy (ensuring your reverse proxy forwards `X-Forwarded-For` or `X-Real-IP` for rate limiting):
   ```bash
   npm run build
   HOST=0.0.0.0 PORT=4321 node ./dist/server/entry.mjs
   ```
