---
name: next-page
description: Make a document type a routable page in the Next app. Covers the page doctype under Brand.Core/Pages, the pageTypes list in apps/web/src/lib/umbraco.ts, the contentType check in the catch-all [[...slug]]/page.tsx, rendering its block lists, metadata via lib/seo.ts toMetadata, the sitemap, and redirects. Use when adding a new page type, when a page 404s in Next although it is published in Umbraco, or when a page is missing from the sitemap.
---

# next-page

Every CMS page renders through one catch-all route, [`[[...slug]]/page.tsx`](../../../apps/web/src/app/[[...slug]]/page.tsx). It works in four steps:

1. Look the path up in the Delivery API with `getContentByPath`.
2. Keep the result only if its `contentType` is a routable page type. Compositions are content types too, but they are never pages.
3. Map the page to metadata with `toMetadata`.
4. Render its block list(s) through `<Blocks>`.

## Adding a page type

1. **Doctype.** Author `Brand.Core/Pages/<Name>/<name>.config` with [usync-author](../usync-author/SKILL.md).
   - Set `IsElement=false`.
   - Compose `Page` (the base page composition) the same way [standardpage.config](../../../Brand.Core/Pages/StandardPage/standardpage.config) does.
   - Allow it as a child of the right parent (`AllowedContentTypes` on the parent).
   - Add no template; this site has no templates.
2. **Blocks.** If the page has a block list, add a property whose `<Definition>` is a Block List DataType `Key`. Reuse `BL - Home Page` or create a new one; see [next-block](../next-block/SKILL.md).
3. **Bundle, boot, types.** Run `mise run usync:bundle`, then `mise run dev`, and wait for the generated model. Then run `mise run web:types`.
4. **Route.** Make the alias routable in **both** places:
   - `pageTypes` in [lib/umbraco.ts](../../../apps/web/src/lib/umbraco.ts). It feeds the sitemap filter.
   - The `contentType` check in `getPage` in `[[...slug]]/page.tsx`. It stays an explicit comparison, not `pageTypes.includes(...)`, so TypeScript narrows the union and `page.properties` is typed.
5. **Render.** If the new type's layout differs, branch on `page.contentType` in `Page`:

   ```tsx
   if (page.contentType === 'articlePage') return <Article page={page} />;
   return <Blocks list={page.properties?.components} />;
   ```

   Put a page-level component in `components/` only when it has real layout. Keep it a server component.
6. **Verify.** Run `mise run web:typecheck`. Then use Playwright to open the page, check `<title>` and the canonical link, and confirm `/sitemap.xml` lists it.

## What you get for free

- **Metadata.** `toMetadata` in [lib/seo.ts](../../../apps/web/src/lib/seo.ts) maps title, description, canonical, robots and Open Graph.
  - It reads the `seoToolkit` object, which is present only once SEO is enabled on the doctype in the backoffice.
  - Without it, the title falls back to the `title` property, then to the node name.
  - Canonicals use `SITE_URL` + `toSitePath(route.path)`.
- **Sitemap.** [sitemap.ts](../../../apps/web/src/app/sitemap.ts) lists every item whose type is in `pageTypes`.
- **Redirects.**
  - A renamed or moved page answers 301 from the Delivery API, and `get()` turns that into `permanentRedirect`.
  - On a 404, the route asks `/api/site/redirect` (Skybrud).
- **Preview.** "Save and preview" works as soon as the type is routable. The draft route looks the item up by id and redirects to its route.
- **Revalidation.** Publishing a page expires its `path:` tag plus `site` and `pages` (see CLAUDE.md "Caching and revalidation"). Fetch through `getContentByPath` and no per-type wiring is needed.

## Paths

Umbraco routes end with `/`; site paths don't. Wherever a route becomes a link, a canonical or a sitemap URL, convert it with `toSitePath()`. Content links go through `linkHref()`.

## Common mistakes

- **Added to `pageTypes` but not to `getPage`.** The page is in the sitemap but returns 404.
- **Added to `getPage` but not to `pageTypes`.** The page renders but is missing from the sitemap.
- **A composition doctype added to the list.** Header, footer and global settings would become routable URLs.
- **Fetching the page with `fetch` directly.** All Umbraco calls go through `get()` in lib/umbraco.ts, for tags, draft mode and redirects.
