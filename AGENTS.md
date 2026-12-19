# AGENTS.md

Instructions and architectural invariants for AI coding agents and contributors working in **Benchrix**.

## Stack & Commands

- **Framework:** Astro (`output: 'server'`) with `@astrojs/cloudflare` (`v15+`, `@cloudflare/vite-plugin`), TypeScript (`strict: true`), Tailwind CSS v4 (`@tailwindcss/vite`), and Vitest.
- **Commands:**
  - `npm run dev` — Start local Astro + Cloudflare Vite dev server.
  - `npx astro check` — TypeScript and `.astro` template typechecking (use `ASTRO_TELEMETRY_DISABLED=1` in restricted sandboxes).
  - `npm test` — Run Vitest unit tests (`tests/`).
  - `npm run build` — Build prerendered static pages (`prerenderEnvironment: 'node'`) and Cloudflare Worker output (`.cloudflare/output`).
  - `npx --yes cf deploy` — Deploy `.cloudflare/output` to Cloudflare Workers. Do **not** add `wrangler.toml` or `wrangler.json` without `cloudflare.config.ts`; `@astrojs/cloudflare` v15 rejects legacy Wrangler configs.

## Hard Architectural Rules

1. **Runtime Portability (`src/`):**
   - Use only standard Web APIs (`fetch`, `Request`, `Response`, `URL`, `AbortSignal`, `crypto.subtle`).
   - **Never** import `node:fs`, `node:net`, `node:dns`, or other Node-only built-ins in `src/`, and **never** use Cloudflare-proprietary bindings (`Astro.locals.runtime`, KV, D1, R2, `caches.default`) in runtime code. This ensures swapping `@astrojs/cloudflare` for `@astrojs/node` requires editing only `astro.config.mjs`.
   - Enforced automatically by `tests/content-integrity.test.ts`.
2. **SSRF & Edge API Safety (`src/utils/ssrf-guard.ts`, `src/utils/rate-limit.ts`, `src/utils/api-response.ts`):**
   - Every `/api/*` endpoint accepting user-supplied URLs or domains must apply `applyRateLimit(request)` and fetch remote resources strictly through `fetchWithLimits(...)`.
   - Do not bypass protocol allowlisting (`http:`, `https:`), credential rejection, private/reserved IPv4 & IPv6 CIDR blocklists, pre-flight DNS checks, the 5-redirect hop limit, the 5,000 ms timeout, or the 512 KB streaming cap.
3. **Hybrid Rendering Split:**
   - Keep `export const prerender = true` on static informational and legal routes (`/about`, `/contact`, `/privacy-policy`, `/terms`, `/disclaimer`, `/guides`).
   - Keep `export const prerender = false` on `/`, `/tools`, `/tools/[slug]`, `/guides/[slug]`, `/api/*`, `/ads.txt`, `/robots.txt`, and `/sitemap.xml`.
4. **Configuration, SEO & AdSense Hygiene:**
   - Central config lives in `src/config/site.ts`. Read AdSense publisher ID from `PUBLIC_ADSENSE_PUBLISHER_ID` (falling back to `ADSENSE_PLACEHOLDER_ID = 'ca-pub-0000000000000000'`).
   - `/ads.txt` is served dynamically by `src/pages/ads.txt.ts`—do not create a conflicting static `public/ads.txt`.
   - `src/components/AdSlot.astro` must only render `<ins>` containers when `siteConfig.adsensePublisherId !== ADSENSE_PLACEHOLDER_ID` **and** a non-empty `slotId` is passed, preserving `min-h-[90px]` / `min-h-[250px]` CLS guards.
   - `src/layouts/BaseLayout.astro` must construct `<link rel="canonical">` strictly from `siteConfig.siteUrl` + normalized `Astro.url.pathname` without query strings.
5. **Tools & Editorial Content (`src/data/tools/`, `src/components/tools/`):**
   - Keep pure, unit-testable tool logic in `src/utils/` and interactive UI in `src/components/tools/`.
   - Register each utility in `src/data/tools/` and export via `src/data/tools/index.ts`.
   - Every tool guide in `src/data/tools/` must contain at least **1,200 words**, production code examples, a structured comparison `<table>`, **5 FAQs** matching `FAQPage` JSON-LD, and **zero emojis** anywhere in UI, guides, or comments (enforced by `tests/content-integrity.test.ts`). Render full guides, FAQs, and `FAQPage` / `TechArticle` JSON-LD on `/guides/[slug]`, keeping `/tools/[slug]` minimal (`SoftwareApplication` JSON-LD only).
6. **UI & Copy Conventions (`src/styles/global.css`):**
   - Use Crisp Technical (light: `#F8FAFC`/`#FFFFFF`/`#E2E8F0`/`#0F766E`) + high-contrast Graphite Studio (dark: `#0F1419`/`#161D24`/`#2E3A47`/`#2DD4BF`) tokens and shared `.btn-*` / `.tool-*` / `.category-*` classes. Avoid hardcoded tool counts in headings or filter labels (e.g., use `All tools`, not `All 9 tools`).

## Verification Before Committing

Always ensure all three pass with zero errors or warnings after your final edit:
1. `ASTRO_TELEMETRY_DISABLED=1 npx astro check`
2. `npm test`
3. `ASTRO_TELEMETRY_DISABLED=1 npm run build`
