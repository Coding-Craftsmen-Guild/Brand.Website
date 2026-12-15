import type { MetadataRoute } from 'next';
import { getPages, toSitePath } from '@/lib/umbraco';
import { siteUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return (await getPages()).map((page) => ({
    url: new URL(toSitePath(page.route.path), siteUrl).href,
    lastModified: page.updateDate,
  }));
}
