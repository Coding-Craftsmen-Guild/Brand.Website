import { umbracoUrl } from '@/lib/umbraco';

// Same-origin proxy for Umbraco media, so next/image treats Delivery API media paths as local
// images and the browser never needs to reach Umbraco directly.
export async function GET(request: Request) {
  const { pathname } = new URL(request.url);
  const upstream = await fetch(`${umbracoUrl}${pathname}`);
  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      'Content-Type': upstream.headers.get('Content-Type') ?? 'application/octet-stream',
      'Cache-Control': upstream.headers.get('Cache-Control') ?? 'public, max-age=3600',
    },
  });
}
