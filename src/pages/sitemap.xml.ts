import type { APIRoute } from 'astro';
import { ALL_TOOLS } from '../data/tools';
import { siteConfig } from '../config/site';
import { getLatestLastReviewed } from '../utils/seo';

export const prerender = false;

export const GET: APIRoute = async () => {
  const base = siteConfig.siteUrl.replace(/\/+$/, '');
  const siteUpdated = siteConfig.lastReviewed;
  const latestCatalogDate = getLatestLastReviewed(ALL_TOOLS, siteUpdated);

  const staticRoutes = [
    { path: '/', lastmod: latestCatalogDate, priority: '1.0', changefreq: 'weekly' },
    { path: '/tools', lastmod: latestCatalogDate, priority: '0.9', changefreq: 'weekly' },
    { path: '/guides', lastmod: latestCatalogDate, priority: '0.9', changefreq: 'weekly' },
    { path: '/about', lastmod: siteUpdated, priority: '0.6', changefreq: 'monthly' },
    { path: '/contact', lastmod: siteUpdated, priority: '0.5', changefreq: 'monthly' },
    { path: '/privacy-policy', lastmod: siteUpdated, priority: '0.4', changefreq: 'monthly' },
    { path: '/terms', lastmod: siteUpdated, priority: '0.4', changefreq: 'monthly' },
    { path: '/disclaimer', lastmod: siteUpdated, priority: '0.4', changefreq: 'monthly' },
  ];

  const toolRoutes = ALL_TOOLS.map((tool) => ({
    path: `/tools/${tool.slug}`,
    lastmod: tool.lastReviewed,
    priority: '0.9',
    changefreq: 'weekly',
  }));

  const guideRoutes = ALL_TOOLS.map((tool) => ({
    path: `/guides/${tool.slug}`,
    lastmod: tool.lastReviewed,
    priority: '0.8',
    changefreq: 'monthly',
  }));

  const urls = [...staticRoutes, ...toolRoutes, ...guideRoutes];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (entry) => `  <url>
    <loc>${base}${entry.path}</loc>
    <lastmod>${entry.lastmod}</lastmod>
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`,
  )
  .join('\n')}
</urlset>
`;

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600',
    },
  });
};
