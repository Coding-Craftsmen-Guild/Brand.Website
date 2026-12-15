---
name: component-developer
description: Entry-point orchestrator for adding any new component to this headless site (Umbraco schema + Next.js render in apps/web). Picks the bucket (pure UI, page-scoped block, shared block, site-wide composition, new page type) from a short decision tree, then delegates to usync-author, umbraco-datatypes, api-types, next-block, next-page and site-endpoint. Use when the user asks to "create a component", "build me a [accordion / card / banner / hero / quote / ...]", "add a [thing] on the [page]", "make a reusable [thing]", "add a [thing] to the header/footer", or anything that introduces new UI to the site.
---

# component-developer

This is the single entry point for "build me a component". It owns the **decision**: which bucket the component belongs to and which skills to chain. The mechanical work is delegated:

- [usync-author](../usync-author/SKILL.md): `.config` authoring, GUID uniqueness, the bundler.
- [umbraco-datatypes](../umbraco-datatypes/SKILL.md): the property editor for each field.
- [api-types](../api-types/SKILL.md): regenerating the TypeScript types after a schema change.
- [next-block](../next-block/SKILL.md): block editor wiring and the React block component.
- [next-page](../next-page/SKILL.md): making a doctype a routable page.
- [site-endpoint](../site-endpoint/SKILL.md): site-wide data through `/api/site`, the React context, and dictionary text.

The site is headless. Umbraco holds the schema and content. Everything the visitor sees is a React component in `apps/web/src/components/`. Read `### Component taxonomy` in [CLAUDE.md](../../../CLAUDE.md) before starting.

## Decision tree (answer in order)

1. **Does an editor fill in its content in the backoffice?**
   - **No.** It is pure UI: `apps/web/src/components/ui/<Name>.tsx`. Go to [Pure UI](#pure-ui).
2. **Is it a page in its own right (it has a URL)?**
   - **Yes.** It is a page type. Use [next-page](../next-page/SKILL.md).
3. **Is it site-wide chrome that exists once per site (header, footer, settings, a cookie bar)?**
   - **Yes.** It is a composition: `Brand.Core/Compositions/<Name>/` plus `components/layout/<Name>.tsx`. Use [site-endpoint](../site-endpoint/SKILL.md).
4. **Is the block used on one page type or on several?**
   - **One page.** It is a page-scoped block: `Brand.Core/Components/<Page>/<Name>/` plus `components/blocks/<Name>.tsx`.
   - **Several pages.** It is a shared block: `Brand.Core/Shared/<Name>/` plus `components/blocks/<Name>.tsx`.
   - For either kind of block, use [next-block](../next-block/SKILL.md).

When unsure between page-scoped and shared, **start page-scoped**. Promoting a block later means moving its `.config` folder and allowing it in more Block List DataTypes. The React component doesn't change.

## Bucket map

| Bucket | Schema | Render | Skills, in order |
|---|---|---|---|
| Pure UI | none | `components/ui/<Name>.tsx` | none |
| Page-scoped block | `Brand.Core/Components/<Page>/<Name>/<name>.config` (`IsElement=true`) | `components/blocks/<Name>.tsx` + `Blocks` registry | umbraco-datatypes → usync-author → next-block (→ api-types) |
| Shared block | `Brand.Core/Shared/<Name>/<name>.config` (`IsElement=true`) | `components/blocks/<Name>.tsx` + `Blocks` registry | umbraco-datatypes → usync-author → next-block (→ api-types) |
| Site-wide composition | `Brand.Core/Compositions/<Name>/<name>.config` (`IsElement=false`, composed by `HomePage`) | `components/layout/<Name>.tsx`, data via `/api/site` | umbraco-datatypes → usync-author → site-endpoint |
| Page type | `Brand.Core/Pages/<Name>/<name>.config` | catch-all route | umbraco-datatypes → usync-author → next-page (→ api-types) |

The order is fixed for every Umbraco-backed bucket:

1. Edit the `.config`.
2. Run `mise run usync:bundle`.
3. Boot the app and wait for the regenerated model.
4. Run `mise run web:types`.
5. Only then write C# or TSX that uses the new type.

## Pure UI

A plain React component with no Umbraco backing, which other components import.

- Create `apps/web/src/components/ui/<Name>.tsx`. Make it a server component unless it needs interaction.
- Give it typed props. Take plain values, not Umbraco models, so it stays reusable.
- Use Tailwind inline and combine classes with `cn()`.
  - Add a `cva` variants helper only when there is real, reused variant logic, as in [Button](../../../apps/web/src/components/ui/Button.tsx).
  - Use the theme tokens in `@theme` ([globals.css](../../../apps/web/src/app/globals.css)) rather than one-off values.
- Text the component shows is passed in by the caller, which takes it from content or the dictionary. Never hardcode UI text.

No `.config`, bundling, DataType or type regeneration is needed.

## Worked example A: "an accordion on the homepage with title, icon, text"

1. **Bucket.** It is editor-managed, not chrome, and used on one page, so it is a page-scoped block in `Brand.Core/Components/HomePage/Accordion/`.
2. **DataTypes** ([umbraco-datatypes](../umbraco-datatypes/SKILL.md)):
   - `title`: Textstring.
   - `icon`: an icon picker if the index has one; otherwise a Textstring holding an icon name.
   - `text`: Textarea, or Richtext if formatting is needed. Ask the user which.
3. **`.config`** ([usync-author](../usync-author/SKILL.md)):
   - Set `IsElement=true` and add a local `content` tab.
   - Use fresh GUIDs and check each for uniqueness.
   - Run `mise run usync:bundle`.
4. **Wiring** ([next-block](../next-block/SKILL.md)):
   - Boot the app.
   - Add `accordion` to `BL - Home Page` in the backoffice, with label `{=title | fallback:Accordion}`.
   - Run `mise run web:types`.
5. **Render.**
   - Write `components/blocks/Accordion.tsx` taking `AccordionElementModel`. Use native `<details>`/`<summary>` so it needs no client JS.
   - Register `accordion: Accordion` in `Blocks.tsx`.
6. **Verify.**
   - Run `mise run web:typecheck` and `mise run web:lint`.
   - Add the block on the homepage, then publish. Revalidation refreshes Next.
   - Check the result with Playwright.

## Worked example B: "a Card UI component with title, image, body and a CTA"

1. **Bucket.** There is no editor-managed content of its own, so it is pure UI: `apps/web/src/components/ui/Card.tsx`.
2. **Props.** `{ title: string; body?: string; image?: { url: string; alt?: string }; cta?: { href: string; label: string } }`.
   - Render the image with `next/image`.
   - Render the CTA with `Button`, which accepts `href`.
3. **Use it** from a block, for example a `CardList` block that maps its items to `<Card>`. That block then follows example A.

## Conventions

- **Server components by default.** Add `'use client'` only for state or browser APIs, and keep the client part small.
- **All Umbraco fetching goes through `lib/umbraco.ts`.** Components receive data as props or through `useSite()`. They never fetch.
- **Links go through `linkHref()`.** Turn routes into site paths with `toSitePath()`.
- **Images use `next/image` with `src={media.url}`.** Always set `sizes` when using `fill`.
- **Generated code is off-limits.** Never edit `apps/web/src/api/` or `Brand.Core/Generated/`.

## When NOT to invoke this skill

- Editing an existing component: go straight to the specialised skill.
- Styling-only changes: no taxonomy decision is involved.
- Infrastructure work (Docker, mise, caching, preview): see CLAUDE.md.
