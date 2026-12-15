import { draftMode } from 'next/headers';
import { permanentRedirect, redirect } from 'next/navigation';
import type { IApiContentResponseModel, IApiMediaWithCropsModel } from '@/api';

export const umbracoUrl = process.env.UMBRACO_URL ?? 'http://localhost:28080';
const revalidate = Number(process.env.UMBRACO_REVALIDATE ?? 300);

// fresh skips the data cache: the revalidate webhook must see what Umbraco just published.
type FetchOptions = { tags: string[]; locale?: string; fresh?: boolean };

// Next strips trailing slashes, so following Umbraco's "/about-us/" as-is costs a second hop.
export const toSitePath = (path: string) => (path.length > 1 ? path.replace(/\/+$/, '') : path);

// Returns null on 404 so callers can map it to notFound(); every other failure throws.
// Draft mode (Umbraco preview) reads unpublished content and bypasses the data cache.
async function get<T>(path: string, { tags, locale, fresh }: FetchOptions): Promise<T | null> {
  const preview = (await draftMode()).isEnabled;
  const headers: Record<string, string> = locale ? { 'Accept-Language': locale } : {};
  if (preview) {
    headers.Preview = 'true';
    headers['Api-Key'] = process.env.UMBRACO_API_KEY ?? '';
  }
  const res = await fetch(`${umbracoUrl}${path}`, {
    headers,
    redirect: 'manual',
    ...(preview || fresh
      ? { cache: 'no-store' as const }
      : { next: { tags: ['umbraco', ...tags], revalidate } }),
  });
  // The Delivery API answers renamed/moved content with a redirect to the current route.
  const location = res.headers.get('location');
  if (res.status >= 300 && res.status < 400 && location) {
    const target = toSitePath(new URL(location, umbracoUrl).pathname);
    if (res.status === 301 || res.status === 308) permanentRedirect(target);
    redirect(target);
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Umbraco ${res.status} for ${path}`);
  return (await res.json()) as T;
}

// Per-page cache tags, so the revalidate webhook expires only what changed:
// `path:/a/b` for the page itself (a cached 404 too) and `under:/`, `under:/a` for each
// ancestor, so a branch publish reaches its descendants. Umbraco matches paths without case.
export const pathTag = (path: string) => `path:${toSitePath(path).toLowerCase()}`;
export const underTag = (path: string) => `under:${toSitePath(path).toLowerCase()}`;

export const getContentByPath = (slug: string[] = [], locale?: string) => {
  const segments = slug.map((s) => s.toLowerCase());
  const ancestors = segments.map((_, i) => `/${segments.slice(0, i).join('/')}`);
  return get<IApiContentResponseModel>(
    `/umbraco/delivery/api/v2/content/item/${slug.map(encodeURIComponent).join('/')}`,
    { tags: ['content', pathTag(`/${segments.join('/')}`), ...ancestors.map(underTag)], locale },
  );
};

export const getContentById = (id: string, locale?: string, fresh?: boolean) =>
  get<IApiContentResponseModel>(`/umbraco/delivery/api/v2/content/item/${encodeURIComponent(id)}`, {
    tags: ['content'],
    locale,
    fresh,
  });

type RedirectResponse = { destination: string; permanent: boolean };

// Skybrud redirects (editor-managed, any old URL), consulted only once a path is a 404.
export const getRedirect = (path: string) =>
  get<RedirectResponse>(`/api/site/redirect?path=${encodeURIComponent(path)}`, {
    tags: ['redirects'],
  });

export type NavItem = { id: string; label: string; path: string };

// shortcut: hand-written mirror of Brand.Core/Api/SiteController.cs SiteResponse, not in the
// Delivery swagger; generate it from a second OpenAPI document if the custom API grows.
export type Site = {
  culture: string;
  siteName: string;
  headerLogo: IApiMediaWithCropsModel | null;
  footerLogo: IApiMediaWithCropsModel | null;
  navigation: NavItem[];
};

export const getSite = async (locale?: string) => {
  const site = await get<Site>('/api/site', { tags: ['site'], locale });
  return (
    site && {
      ...site,
      navigation: site.navigation.map((n) => ({ ...n, path: toSitePath(n.path) })),
    }
  );
};

// Dictionary keys are dotted (Common.ReadMore); the namespace is the parent key.
export const dictionaryTag = (ns: string) => `dictionary:${ns.toLowerCase()}`;

export const getDictionary = async (ns: string, locale?: string) =>
  (await get<Record<string, string>>(`/api/site/dictionary/${encodeURIComponent(ns)}`, {
    tags: ['dictionary', dictionaryTag(ns)],
    locale,
  })) ?? {};

// Routable page types; compositions (header, footer, globalSettings) are content too.
export const pageTypes = ['homePage', 'standardPage'];

type PagedContent = { total: number; items: IApiContentResponseModel[] };

export const getPages = async (locale?: string) => {
  const pages: IApiContentResponseModel[] = [];
  const take = 500;
  for (let skip = 0; ; skip += take) {
    const page = await get<PagedContent>(
      `/umbraco/delivery/api/v2/content?filter=contentType:${pageTypes.join(',')}&sort=createDate:asc&skip=${skip}&take=${take}`,
      { tags: ['content', 'pages'], locale },
    );
    pages.push(...(page?.items ?? []));
    if (!page?.items.length || pages.length >= page.total) return pages;
  }
};
