---
name: api-types
description: Regenerate the typed Delivery API client in apps/web/src/api with `mise run web:types` (@hey-api/openapi-ts against the running Umbraco's Delivery API swagger, typed per doc type by Umbraco.Community.DeliveryApiExtensions). Use after adding or changing any document type, element type or property, when a generated type like <Name>ElementModel or a contentType literal is missing, or when TypeScript says a property doesn't exist on a page or block.
---

# api-types

[apps/web/src/api/](../../../apps/web/src/api/) is **generated**. Never hand-edit it. It is committed, like the ModelsBuilder models, so PRs show the type deltas and the Docker image builds without a running Umbraco.

## How it is produced

- `Umbraco.Community.DeliveryApiExtensions` (in `Brand.Web`) makes the Delivery API swagger typed per doc type. As a result:
  - `IApiContentResponseModel` is a discriminated union on `contentType`, for example `'homePage' | 'standardPage' | …`.
  - `IApiElementModel` is a discriminated union over element types, with one `<Name>ElementModel` each.
  - Each member carries its typed `properties`.
- [openapi-ts.config.ts](../../../apps/web/openapi-ts.config.ts) reads `${UMBRACO_URL ?? 'http://localhost:28080'}/umbraco/swagger/delivery/swagger.json`. It writes **types only** (plugin `@hey-api/typescript`, no SDK client) to `src/api`, then runs Prettier on the output.
- Fetching is not generated. It lives in [lib/umbraco.ts](../../../apps/web/src/lib/umbraco.ts), which imports these types.

## Regenerate

1. Make sure Umbraco is running (`mise run dev`) with the new schema imported and models regenerated. See the bootstrap order in CLAUDE.md.
2. Run `mise run web:types`.
3. Run `mise run web:typecheck`. New element types now fail the `Blocks` registry until they have a component ([next-block](../next-block/SKILL.md)). That failure is intended.
4. Commit the changes under `apps/web/src/api/` together with the schema change.

If Umbraco runs somewhere else, set `UMBRACO_URL` for the command.

## Using the types

- Narrow with `contentType`. An explicit comparison narrows; `array.includes()` does not.
  ```ts
  if (content?.contentType === 'standardPage') content.properties?.components; // typed
  ```
- Block components take the element model directly: `function HeroBanner({ properties }: HeroBannerElementModel)`.
- Media is `IApiMediaWithCropsModel` (`url`, `width`, `height`, `crops`, `focalPoint`). Pass `url` to `next/image`.
- Link pickers give `ApiLinkModel`. Turn it into an href with `linkHref()`.
- The custom `/api/site*` endpoints are **not** in this swagger. Their TypeScript types are hand-written in lib/umbraco.ts ([site-endpoint](../site-endpoint/SKILL.md)).

## Troubleshooting

- **The new type is missing after regeneration.** The doctype wasn't imported, or the swagger was cached. Confirm the doctype exists in the backoffice, restart Umbraco, and run the command again.
- **`fetch failed` / ECONNREFUSED.** Umbraco isn't running, or `UMBRACO_URL` is wrong.
- **Properties are typed `unknown`.** The property editor has no Delivery API output type. Check the editor and its DataType ([umbraco-datatypes](../umbraco-datatypes/SKILL.md)).
- **A huge diff from formatting only.** The Prettier postProcess didn't run. Run `mise run format`.
