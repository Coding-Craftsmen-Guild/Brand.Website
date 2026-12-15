import { revalidateTag } from 'next/cache';
import { isValidSecret } from '@/lib/secret';
import { dictionaryTag, getContentById, pathTag, underTag } from '@/lib/umbraco';

// Mirrors Brand.Core RevalidationRequest. changeTypes is Umbraco's TreeChangeTypes as text.
type Body = { kind?: string; items?: { key: string; changeTypes: string }[]; keys?: string[] };

const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const allContent = ['content', 'site'];

// Every dotted prefix of a changed key is a namespace that may list it:
// Common.Menu.Open expires Common, Common.Menu and Common.Menu.Open.
function dictionaryTags(keys: string[]): string[] {
  const valid = keys.every((k) => typeof k === 'string' && k && k.length < 200);
  if (!keys.length || keys.length > 50 || !valid) return ['dictionary'];
  const tags = new Set<string>();
  for (const key of keys) {
    const parts = key.split('.');
    parts.forEach((_, i) => tags.add(dictionaryTag(parts.slice(0, i + 1).join('.'))));
  }
  return [...tags];
}

// Turns a change into the cache tags to expire. Anything unclear expires more, never less.
async function tagsFor(body: Body | null): Promise<string[]> {
  if (body?.kind === 'dictionary') return dictionaryTags(body.keys ?? []);
  // Media URLs and logos are embedded in pages and in /api/site.
  if (body?.kind === 'media') return allContent;
  if (body?.kind !== 'content') return ['umbraco'];

  const items = body.items ?? [];
  if (!items.length || items.length > 50 || !items.every((i) => guid.test(i.key))) {
    return allContent;
  }
  // Any page can change navigation and the sitemap.
  const tags = new Set(['site', 'pages']);
  for (const { key, changeTypes } of items) {
    if (/Remove|RefreshAll/.test(changeTypes)) return allContent;
    // shortcut: the old path of a renamed or moved page, and pages that embed this one through
    // a picker, stay cached up to the revalidate interval; send old routes and tracked references
    // from Umbraco if editors notice.
    const content = await getContentById(key, undefined, true);
    // Unpublished: its old path is unknown here.
    if (!content) return allContent;
    tags.add(pathTag(content.route.path));
    if (changeTypes.includes('RefreshBranch')) tags.add(underTag(content.route.path));
  }
  return [...tags];
}

// Called by Brand.Core RevalidationService after every content/media/dictionary cache refresh.
export async function POST(request: Request) {
  if (!isValidSecret(request.headers.get('x-revalidate-secret'))) {
    return new Response('Unauthorized', { status: 401 });
  }
  const tags = await tagsFor(await request.json().catch(() => null));
  for (const tag of tags) revalidateTag(tag, { expire: 0 });
  return Response.json({ revalidated: tags });
}
