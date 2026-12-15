---
name: next-block
description: Add a block (an IsElement element type) end to end, from Umbraco schema to Next render. Covers Block List vs Block Grid vs single-block, adding the element to a block editor DataType (contentElementTypeKey, UFM label), regenerating types, writing apps/web/src/components/blocks/<Name>.tsx from the generated <Name>ElementModel, and registering it in the typed Blocks registry. Use when adding a block to a page, wiring an element type into a block editor, or debugging a block that doesn't render.
---

# next-block

A working block has four parts. Each part has an owner:

1. **Element type**: an `IsElement=true` `.config` under `Brand.Core/Components/<Page>/<Name>/` (page-scoped) or `Brand.Core/Shared/<Name>/` (shared). Author it with [usync-author](../usync-author/SKILL.md) and pick property editors with [umbraco-datatypes](../umbraco-datatypes/SKILL.md).
2. **Block editor DataType**: the picker editors see. It is authored in the backoffice and exported by uSync to `Brand.Web/uSync/v17/DataTypes/`.
3. **Consumer property**: a property on the page doctype whose `<Definition>` is that DataType's `Key`.
4. **Render**: `apps/web/src/components/blocks/<Name>.tsx`, registered in [Blocks.tsx](../../../apps/web/src/components/blocks/Blocks.tsx).

## Block editor choice

| Editor | When |
|---|---|
| **Block List** (`Umbraco.BlockList`) | An ordered, single-column sequence of page sections. This is the default. HomePage `components` uses it. |
| **Block Grid** (`Umbraco.BlockGrid`) | The editor controls layout: widths, columns, nested areas. Don't use it for purely sequential content. |
| **Single block** (Block List limited to one) | One-of slots, such as a single hero. Cheap to upgrade to a list later. |

## Steps (order matters)

1. Author the element `.config` (usync-author). Keep `<Variations>Nothing</Variations>` unless the block content itself must vary by culture.
2. Run `mise run usync:bundle`.
3. Boot with `mise run dev` and wait for `Brand.Core/Generated/<Name>.generated.cs`. If it doesn't appear, save the doctype in the backoffice.
4. In the backoffice, add the element type to the block editor DataType (Settings → Data Types, for example `BL - Home Page`). Set a UFM label and save. uSync writes `Brand.Web/uSync/v17/DataTypes/<Name>.config`. Commit it.
5. With Umbraco running, run `mise run web:types` ([api-types](../api-types/SKILL.md)). `IApiElementModel` now includes `contentType: '<alias>'` and `<Name>ElementModel` exists.
6. Write the component and register it, as described below.
7. Run `mise run web:typecheck` and `mise run web:lint`. Check the page in the browser with Playwright.

## Block editor DataType `Config` JSON

```json
{
  "blocks": [
    { "contentElementTypeKey": "58cd990a-e9cd-41f6-9f78-86d60e6e4790", "label": "Hero Banner - {=title}" }
  ]
}
```

- `contentElementTypeKey` is the element `.config`'s `Key`.
- `label` uses Umbraco Flavored Markdown (UFM). `{{angular}}` syntax renders literally in Umbraco 14+.
- Useful filters: `{=title | fallback:Untitled}`, `{=text | truncate:50}`, and `{=body | stripHtml}`. `stripHtml` is required for richtext.
- Make structural changes in the backoffice. Hand-edit the `.config` only for spot fixes, such as a label string.

[BLHomePage.config](../../../Brand.Web/uSync/v17/DataTypes/BLHomePage.config) accepts `heroBanner`. The HomePage `components` property points at it (`<Definition>830c5431-…</Definition>`). If a page needs a different set of allowed blocks, create a new Block List DataType in the backoffice, then point the page property's `<Definition>` at its `Key`. Reuse an existing DataType when its whitelist already fits.

## The component

A block component receives the generated element model as props. It does not receive a hand-written view model.

```tsx
import Image from 'next/image';
import type { HeroBannerElementModel } from '@/api';
import { Button } from '@/components/ui/Button';
import { linkHref } from '@/lib/link';

export function HeroBanner({ properties }: HeroBannerElementModel) {
  const background = properties?.background?.[0];
  return (
    <section className="relative isolate">
      {background && (
        <Image src={background.url} alt="" fill priority sizes="100vw" className="-z-10 object-cover" />
      )}
      {properties?.title && <h1>{properties.title}</h1>}
      {properties?.buttons?.map((link, i) => (
        <Button key={i} href={linkHref(link)} target={link.target}>
          {link.title}
        </Button>
      ))}
    </section>
  );
}
```

This is a trimmed version of the real [HeroBanner.tsx](../../../apps/web/src/components/blocks/HeroBanner.tsx).

Rules:

- **Server component.** Add `'use client'` only for interaction. When you do, keep the client part small and pass it plain props.
- **Images.** Use `next/image` with `src={media.url}`. Media URLs are `/media/...` and Next proxies them same-origin ([media route](../../../apps/web/src/app/media/[...path]/route.ts)), so the default loader resizes them. Always set `sizes` when using `fill`. Never build an Umbraco URL by hand.
- **Links.** Pass link-picker values through `linkHref()` ([lib/link.ts](../../../apps/web/src/lib/link.ts)). Never read `route.path` directly.
- **Classes.** Use Tailwind inline and combine with `cn()`. Reuse `ui/` components such as `Button`. Theme tokens live in `@theme` in [globals.css](../../../apps/web/src/app/globals.css).
- **UI text** that isn't block content comes from the dictionary, not from literals. In a server component use `await getT('<Namespace>')` ([site-endpoint](../site-endpoint/SKILL.md)).
- **Empty values.** Every property can be null. Render nothing for a missing optional part rather than throwing.

Register the component:

```ts
const blocks: { [K in IApiElementModel['contentType']]: ComponentType<Extract<IApiElementModel, { contentType: K }>> } = {
  heroBanner: HeroBanner,
  myBlock: MyBlock,
};
```

The registry type is a mapped type over every element type. If an element type has no component, `web:typecheck` fails. That failure is intended.

## Pages render blocks with

```tsx
<Blocks list={page.properties?.components} />
```

A new block-list property on a page needs its own `<Blocks list={…} />` call in the page render ([next-page](../next-page/SKILL.md)).

## Common mistakes

- **`IsElement` is false.** The block won't appear in any block editor picker.
- **The DataType `.config` isn't committed.** The block works locally but no other environment sees it.
- **Writing TSX before `web:types`.** The type-check fails because the element model doesn't exist yet.
- **A composition consumed by the element has `IsElement=false`.** ModelsBuilder aborts. See CLAUDE.md.
- **Editing `apps/web/src/api/` by hand.** It is overwritten on the next regeneration.
