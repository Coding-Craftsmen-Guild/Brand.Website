import type { Metadata } from 'next';
import type { IApiContentResponseModel } from '@/api';
import { toSitePath } from '@/lib/umbraco';

export const siteUrl = process.env.SITE_URL || 'http://localhost:3000';

type MetaTags = Partial<
  Record<
    | 'title'
    | 'metaDescription'
    | 'openGraphTitle'
    | 'openGraphDescription'
    | 'canonicalUrl'
    | 'robots',
    string | null
  >
> & { openGraphImage?: string | { url?: string } | null };

// SeoToolkit adds `seoToolkit.metaFields` to Delivery API items (fields are null until set).
// shortcut: openGraphImage shape not yet seen filled in; verify once an editor sets one.
export function toMetadata(page: IApiContentResponseModel): Metadata {
  const meta = (page as { seoToolkit?: { metaFields?: MetaTags } }).seoToolkit?.metaFields ?? {};
  const title =
    meta.title || (page.properties as { title?: string })?.title || page.name || undefined;
  const description = meta.metaDescription || undefined;
  const image =
    typeof meta.openGraphImage === 'string' ? meta.openGraphImage : meta.openGraphImage?.url;
  return {
    title,
    description,
    robots: meta.robots || undefined,
    alternates: { canonical: meta.canonicalUrl || toSitePath(page.route.path) },
    openGraph: {
      title: meta.openGraphTitle || title,
      description: meta.openGraphDescription || description,
      images: image ? [image] : undefined,
    },
  };
}
