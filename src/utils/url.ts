/**
 * Builds a canonical URL from the configured site origin and request pathname,
 * stripping all query parameters/fragments and normalizing trailing slashes.
 */
export function buildCanonicalUrl(siteUrl: string, pathname: string): string {
  const base = siteUrl.replace(/\/+$/, '');
  const pathOnly = pathname.split('?')[0]?.split('#')[0] ?? '/';
  const collapsed = pathOnly.replace(/\/{2,}/g, '/').replace(/\/+$/, '');
  const withoutIndex = collapsed.replace(/\/index\.html$/, '');
  const normalized = withoutIndex.replace(/\.html$/, '');
  if (normalized === '' || normalized === '/') {
    return `${base}/`;
  }
  return `${base}${normalized.startsWith('/') ? normalized : `/${normalized}`}`;
}
