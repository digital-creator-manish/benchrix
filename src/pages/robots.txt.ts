import type { APIRoute } from 'astro';
import { siteConfig } from '../config/site';

export const prerender = false;

export const GET: APIRoute = async () => {
  const base = siteConfig.siteUrl.replace(/\/+$/, '');
  const body = `User-agent: *
Allow: /
Disallow: /api/

Sitemap: ${base}/sitemap.xml
`;

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600',
    },
  });
};
