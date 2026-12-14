export interface AuthorProfile {
  name: string;
  role: string;
  bio: string;
}

export interface SiteConfig {
  siteName: string;
  siteUrl: string;
  contactEmail: string;
  adsensePublisherId: string;
  userAgent: string;
  author: AuthorProfile;
  lastReviewed: string;
}

export const ADSENSE_PLACEHOLDER_ID = 'ca-pub-0000000000000000';

export function normalizeAdsenseClientId(raw?: string): string {
  const trimmed = raw?.trim();
  if (!trimmed) return ADSENSE_PLACEHOLDER_ID;
  if (trimmed.startsWith('ca-pub-')) return trimmed;
  if (trimmed.startsWith('pub-')) return `ca-${trimmed}`;
  if (/^\d+$/.test(trimmed)) return `ca-pub-${trimmed}`;
  return trimmed;
}

export function getAdsTxtAccountId(clientId: string): string {
  return clientId.replace(/^ca-/, '');
}

const rawEnvPublisherId =
  import.meta.env.PUBLIC_ADSENSE_PUBLISHER_ID ??
  (typeof process !== 'undefined' ? process.env.PUBLIC_ADSENSE_PUBLISHER_ID : undefined);

export const siteConfig: SiteConfig = {
  siteName: 'Benchrix',
  siteUrl: 'https://benchrix.com',
  contactEmail: 'contact@benchrix.com',
  adsensePublisherId: normalizeAdsenseClientId(rawEnvPublisherId),
  userAgent: 'BenchrixBot/1.0 (+https://benchrix.com/about)',
  author: {
    name: 'Senior Software Engineer',
    role: 'Distributed Systems & Cloud Architect',
    bio: '12+ years designing backend microservices, cloud infrastructure, and developer tooling.',
  },
  lastReviewed: '2026-12-13',
};
