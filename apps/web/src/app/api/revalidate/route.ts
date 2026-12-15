import { revalidateTag } from 'next/cache';
import { isValidSecret } from '@/lib/secret';

// Called by Brand.Core RevalidationService after every content/media/dictionary cache refresh.
export function POST(request: Request) {
  if (!isValidSecret(request.headers.get('x-revalidate-secret'))) {
    return new Response('Unauthorized', { status: 401 });
  }
  // shortcut: drops every Umbraco-tagged fetch, not only the changed item; send content keys
  // from the webhook and tag fetches per item if the site grows large enough for this to hurt.
  revalidateTag('umbraco', { expire: 0 });
  return Response.json({ revalidated: true });
}
