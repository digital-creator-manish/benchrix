export interface JsonLdBlockResult {
  index: number;
  raw: string;
  validJson: boolean;
  error: string | null;
  context: string | null;
  types: string[];
  parsed: unknown | null;
}

export interface MetaInspectionResult {
  title: string | null;
  titleLength: number;
  titleStatus: 'pass' | 'warn' | 'fail';
  description: string | null;
  descriptionLength: number;
  descriptionStatus: 'pass' | 'warn' | 'fail';
  canonical: string | null;
  metaRobots: string | null;
  xRobotsTag: string | null;
  openGraph: Record<string, string>;
  twitter: Record<string, string>;
  jsonLdBlocks: JsonLdBlockResult[];
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .trim();
}

function parseTagAttributes(tagStr: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(tagStr)) !== null) {
    const key = match[1]?.toLowerCase();
    if (!key) continue;
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[key] = decodeHtmlEntities(val);
  }
  return attrs;
}

function extractTypesFromJsonLd(node: unknown, out: Set<string>): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) extractTypesFromJsonLd(item, out);
    return;
  }
  const obj = node as Record<string, unknown>;
  const t = obj['@type'];
  if (typeof t === 'string') {
    out.add(t);
  } else if (Array.isArray(t)) {
    for (const item of t) {
      if (typeof item === 'string') out.add(item);
    }
  }
  if (Array.isArray(obj['@graph'])) {
    extractTypesFromJsonLd(obj['@graph'], out);
  }
}

export function parseHtmlMetaAndSchema(html: string, xRobotsTag: string | null = null): MetaInspectionResult {
  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1]!.replace(/\s+/g, ' ').trim()) : null;
  const titleLength = title ? title.length : 0;
  const titleStatus: 'pass' | 'warn' | 'fail' =
    !title ? 'fail' : titleLength >= 30 && titleLength <= 65 ? 'pass' : 'warn';

  let description: string | null = null;
  let metaRobots: string | null = null;
  const openGraph: Record<string, string> = {};
  const twitter: Record<string, string> = {};

  const metaRegex = /<meta\b([^>]*?)>/gi;
  let metaMatch: RegExpExecArray | null;
  while ((metaMatch = metaRegex.exec(html)) !== null) {
    const attrs = parseTagAttributes(metaMatch[1] ?? '');
    const name = attrs['name']?.toLowerCase();
    const property = attrs['property']?.toLowerCase();
    const content = attrs['content'];

    if (content === undefined) continue;

    if (name === 'description' && description === null) {
      description = content;
    } else if (name === 'robots') {
      metaRobots = content;
    }

    if (property?.startsWith('og:')) {
      openGraph[property] = content;
    }
    if (name?.startsWith('twitter:') || property?.startsWith('twitter:')) {
      const key = (name ?? property)!;
      twitter[key] = content;
    }
  }

  const descriptionLength = description ? description.length : 0;
  const descriptionStatus: 'pass' | 'warn' | 'fail' =
    !description ? 'fail' : descriptionLength >= 110 && descriptionLength <= 165 ? 'pass' : 'warn';

  let canonical: string | null = null;
  const linkRegex = /<link\b([^>]*?)>/gi;
  let linkMatch: RegExpExecArray | null;
  while ((linkMatch = linkRegex.exec(html)) !== null) {
    const attrs = parseTagAttributes(linkMatch[1] ?? '');
    const relTokens = (attrs['rel'] ?? '').toLowerCase().split(/\s+/);
    if (relTokens.includes('canonical') && attrs['href']) {
      canonical = attrs['href'];
      break;
    }
  }

  const jsonLdBlocks: JsonLdBlockResult[] = [];
  const scriptRegex = /<script\b([^>]*?)>([\s\S]*?)<\/script>/gi;
  let scriptMatch: RegExpExecArray | null;
  let idx = 0;
  while ((scriptMatch = scriptRegex.exec(html)) !== null) {
    const attrs = parseTagAttributes(scriptMatch[1] ?? '');
    const type = (attrs['type'] ?? '').toLowerCase().split(';')[0]?.trim();
    if (type !== 'application/ld+json') continue;

    const raw = (scriptMatch[2] ?? '').trim();
    idx += 1;
    try {
      const parsed = JSON.parse(raw) as unknown;
      const types = new Set<string>();
      extractTypesFromJsonLd(parsed, types);
      let context: string | null = null;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const ctx = (parsed as Record<string, unknown>)['@context'];
        context = typeof ctx === 'string' ? ctx : ctx ? JSON.stringify(ctx) : null;
      }
      jsonLdBlocks.push({
        index: idx,
        raw,
        validJson: true,
        error: null,
        context,
        types: Array.from(types),
        parsed,
      });
    } catch (err) {
      jsonLdBlocks.push({
        index: idx,
        raw,
        validJson: false,
        error: err instanceof Error ? err.message : 'Invalid JSON syntax',
        context: null,
        types: [],
        parsed: null,
      });
    }
  }

  return {
    title,
    titleLength,
    titleStatus,
    description,
    descriptionLength,
    descriptionStatus,
    canonical,
    metaRobots,
    xRobotsTag,
    openGraph,
    twitter,
    jsonLdBlocks,
  };
}
