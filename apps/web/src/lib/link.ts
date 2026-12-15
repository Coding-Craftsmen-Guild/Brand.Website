import type { ApiLinkModel } from '@/api';

// Content links carry a route; media and external links carry a url.
export const linkHref = (link: ApiLinkModel) =>
  (link.route?.path ?? link.url ?? '') + (link.queryString ?? '');
