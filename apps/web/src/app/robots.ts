import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/seo';

// SITE_URL is a runtime env var in the container, so never bake it in at build time.
export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: new URL('/sitemap.xml', siteUrl).href,
  };
}
