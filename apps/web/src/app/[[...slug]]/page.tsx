import type { Metadata } from 'next';
import { notFound, permanentRedirect, redirect } from 'next/navigation';
import { Blocks } from '@/components/blocks/Blocks';
import { getContentByPath, getRedirect } from '@/lib/umbraco';
import { toMetadata } from '@/lib/seo';

type Props = {
  params: Promise<{ slug?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// Compositions (header, footer, globalSettings) are content types too, but never routable pages.
// Keep in step with pageTypes in lib/umbraco.ts.
async function getPage({ params }: Props) {
  const content = await getContentByPath((await params).slug);
  return content?.contentType === 'homePage' || content?.contentType === 'standardPage'
    ? content
    : null;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const page = await getPage(props);
  return page ? toMetadata(page) : {};
}

export default async function Page(props: Props) {
  const page = await getPage(props);
  if (!page) {
    // The query goes along so Skybrud can match on it and forward it when a rule says so.
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(await props.searchParams)) {
      for (const v of [value ?? []].flat()) query.append(key, v);
    }
    const path = `/${((await props.params).slug ?? []).join('/')}`;
    const target = await getRedirect(query.size ? `${path}?${query}` : path);
    if (target) (target.permanent ? permanentRedirect : redirect)(target.destination);
    notFound();
  }
  return <Blocks list={page.properties?.components} />;
}
