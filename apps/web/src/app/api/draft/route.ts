import { draftMode } from 'next/headers';
import { redirect } from 'next/navigation';
import { getContentById, toSitePath } from '@/lib/umbraco';
import { isValidSecret } from '@/lib/secret';

// Entry point for Umbraco's "Save and preview" (Brand.Core NextPreviewUrlProvider).
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  if (!isValidSecret(params.get('secret'))) return new Response('Unauthorized', { status: 401 });

  const id = params.get('id');
  if (!id) return new Response('Missing id', { status: 400 });

  (await draftMode()).enable();
  const content = await getContentById(id, params.get('culture') ?? undefined);
  if (!content) return new Response('Not found', { status: 404 });
  redirect(toSitePath(content.route.path));
}
