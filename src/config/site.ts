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

export const siteConfig: SiteConfig = {
  siteName: 'Benchrix',
  siteUrl: 'https://benchrix.com',
  contactEmail: 'contact@benchrix.com',
  adsensePublisherId: 'ca-pub-0000000000000000',
  userAgent: 'BenchrixBot/1.0 (+https://benchrix.com/about)',
  author: {
    name: 'Senior Software Engineer',
    role: 'Distributed Systems & Cloud Architect',
    bio: '12+ years designing backend microservices, cloud infrastructure, and developer tooling.',
  },
  lastReviewed: '2026-12-13',
};

export const ADSENSE_PLACEHOLDER_ID = 'ca-pub-0000000000000000';
