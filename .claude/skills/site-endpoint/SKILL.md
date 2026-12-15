---
name: site-endpoint
description: Site-wide data (header, footer, global settings, navigation, logos) and dictionary text served by Umbraco's custom /api/site endpoints and consumed in Next through the root layout, SiteProvider/useSite and getT. Use when adding a field to the header/footer/settings, a new site-wide composition, a new dictionary namespace, or any data every page needs that is not part of a page's Delivery API payload.
---

# site-endpoint

Site-wide data does **not** come from the Delivery API page payload. Umbraco shapes it once in [SiteController](../../../Brand.Core/Api/SiteController.cs). Next fetches it once per request (served from the data cache) in the root [layout.tsx](../../../apps/web/src/app/layout.tsx) and shares it.

| Endpoint | Returns | Next helper | Cache tag |
|---|---|---|---|
| `GET /api/site` | `SiteResponse`: culture, siteName, logos, navigation | `getSite()` | `site` |
| `GET /api/site/dictionary/{ns}` | the direct children of dictionary item `ns`, as `{ "Common.ReadMore": "Read more" }` | `getDictionary(ns)`, `getT(ns)` | `dictionary` |
| `GET /api/site/redirect?path=` | `{ destination, permanent }` or 404 | `getRedirect(path)` | `redirects` |

All three read the culture from `Accept-Language` and fall back to the default language.

## Adding a site-wide field (for example a footer text)

1. **Schema.** Add the property to the composition's `.config` (`Brand.Core/Compositions/<Name>/`) with [usync-author](../usync-author/SKILL.md).
   - The composition is `IsElement=false` and composed by `HomePage`.
   - Bundle, boot, and wait for the regenerated model **before** touching C#. See the bootstrap order in CLAUDE.md.
2. **C#.**
   - Add a member to the `SiteResponse` record in `SiteController` and fill it from `root` (the typed `Models.HomePage`).
   - Build media with `IApiMediaWithCropsBuilder`, so the front end gets the same shape as the Delivery API (`IApiMediaWithCropsModel`).
   - Build links and routes with the Delivery API builders (`IApiContentRouteBuilder`) rather than `Url()`, so paths match.
   - Anything with logic goes in a service: `Brand.Core/Services/<Name>Service.cs` with an `I<Name>Service`, registered in `RegisterCore`. Keep the controller thin. [NavigationService](../../../Brand.Core/Services/NavigationService.cs) is the example.
   - A new C# file is a rude edit, so restart `dotnet watch`.
3. **TS type.** Mirror the field on `Site` in [lib/umbraco.ts](../../../apps/web/src/lib/umbraco.ts).
   - The custom API is not in the Delivery swagger, so this type is hand-written.
   - Reuse generated types for nested shapes, for example `IApiMediaWithCropsModel`.
   - If the value contains Umbraco routes, normalise them with `toSitePath` inside `getSite`, the same way `navigation` is.
4. **Use it.**
   - Server components get `site` as a prop from the layout, as [Footer](../../../apps/web/src/components/layout/Footer.tsx) does.
   - Client components call `useSite()` from [site-context.tsx](../../../apps/web/src/lib/site-context.tsx), as Header does.
   - Never call `getSite()` again in a client component.
5. **Verify.**
   - Run `curl http://localhost:28080/api/site` to check the shape.
   - Run `mise run web:typecheck`.
   - Check the page with Playwright.

## Adding a site-wide composition (a new layout region)

1. Create `Brand.Core/Compositions/<Name>/<name>.config`, compose it on `HomePage`, then bundle and boot.
2. Expose its data through `SiteResponse`, following the steps above.
3. Render it in `apps/web/src/components/layout/<Name>.tsx` and mount it in the root layout.

## Dictionary (UI text)

- **Author.** Add a `.config` per item under a `Dictionary/` folder, using dotted keys such as `Common.ReadMore` (usync-author `## Dictionary authoring`). Check every new GUID for uniqueness.
  - Cross-cutting keys go under `Brand.Core/Dictionary/`.
  - Component-specific keys go next to the component.
  - The top-level parent is the namespace.
- **Read on the server.**
  ```tsx
  const t = await getT('Common');
  t('Common.ReadMore'); // a miss returns the key, rendered visibly
  ```
- **Load only what you render.** Fetch only the namespaces the current tree renders. Each one is a separate cached request. The root layout already loads `Common`.
- **Client components** receive strings as props, the way `Header` gets `homeLabel` and `menuLabel`. Don't fetch dictionaries on the client.
- **No hardcoded UI text or culture.** English is the only language today, but the site must stay multilingual-ready.

## Caching

- Every call goes through `get()` in lib/umbraco.ts, with tags `umbraco` plus the endpoint's tag and `revalidate: 300`.
- Any Umbraco save, publish, unpublish, move, sort or delete of content, media or dictionary items triggers [RevalidateOnCacheRefreshHandler](../../../Brand.Core/Notifications/RevalidateOnCacheRefreshHandler.cs). The handler POSTs to `/api/revalidate`, and Next expires the `site` tag on any content or media change, `dictionary:<ns>` for the namespaces of a changed dictionary key (all `dictionary` on a delete, rename or move). New fields need no extra cache wiring as long as the fetch goes through `lib/umbraco.ts` with the right tag.
- In draft mode, `get()` skips the cache.

## Common mistakes

- **C# written before the model regenerates.** The build fails, the app can't boot, and the model is never generated.
- **Querying site data from a page component.** It belongs in `SiteResponse` and the context.
- **Calling `fetch` against Umbraco outside `lib/umbraco.ts`.** It loses tags, draft mode and redirect handling.
- **Returning `IPublishedContent` or media objects from the controller.** Map them to records or Delivery API models first.
