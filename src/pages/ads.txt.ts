import type { APIRoute } from 'astro';
import { ADSENSE_PLACEHOLDER_ID, getAdsTxtAccountId, siteConfig } from '../config/site';

export const prerender = false;

export const GET: APIRoute = async () => {
  if (siteConfig.adsensePublisherId === ADSENSE_PLACEHOLDER_ID) {
    return new Response('# AdSense publisher ID not configured.\n', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, s-maxage=3600',
      },
    });
  }

  const accountId = getAdsTxtAccountId(siteConfig.adsensePublisherId);
  const body = `google.com, ${accountId}, DIRECT, f08c47fec0942fa0\n`;

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600',
    },
  });
};
