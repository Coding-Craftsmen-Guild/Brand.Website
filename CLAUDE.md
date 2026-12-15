# Setup rules

These are the conventions for working in this repo. Follow them by default; deviate only with reason.

The site is **headless**. Umbraco (`Brand.Web` + `Brand.Core`) is the CMS and serves only APIs: the Delivery API plus a few custom endpoints. Everything the visitor sees is rendered by the Next.js app in [apps/web/](apps/web/). Umbraco has no templates, Razor views or client assets.

## Tooling

- Toolchain is pinned in [.mise.toml](.mise.toml). Run `mise install` before doing anything else, then `mise run setup` (dotnet tools + `apps/web` npm install).
- Run all repo commands through `mise run <task>`, not ad-hoc shells. If a recurring command doesn't have a task, add one to `.mise.toml` instead of documenting it elsewhere.
- This extends to the **Docker build**: both build stages install mise and run mise tasks (`publish` for Umbraco, `web:install` + `web:build` for Next), so `.mise.toml` is the single definition of every build step. Never duplicate a build command as a Dockerfile `RUN` — add/extend a mise task and wire it in.
- Scripts under `tools/` are bash (`*.sh`), invoked via `bash tools/<name>.sh` from mise tasks (see `clone-project`). On Windows, bash comes from Git Bash. Don't introduce other scripting languages for tooling.

## Code style

- Format everything via `mise run format` — csharpier for C#, Prettier for `apps/web`. CI gate is `mise run format:check`. Lint and type-check the front end with `mise run web:lint` and `mise run web:typecheck`.
- No comments unless the *why* is non-obvious. Don't restate what the code already says.
- Nullable reference types are **disabled** in every C# project (`<Nullable>disable</Nullable>`). Don't write `?` on reference type declarations (parameters, properties, return types, fields). Value type `?` (e.g., `int?`, `DateTime?`) is fine — that's `Nullable<T>`, not the reference-type annotation. If a new project is added, set `<Nullable>disable</Nullable>` to match. (TypeScript in `apps/web` is `strict`; this rule is C# only.)
- `Brand.Web`, `brand.web` and `brand.site` are placeholder names. To start a new project from this template, use `mise run clone-project <NewName> <DestinationPath>` — never hand-edit folder/csproj names. It copies the tracked tree (via `git archive HEAD`) into the destination, rewrites the placeholder, and `git init`s a fresh repo there.

## Skills

Specialised skills auto-load. The model picks by description; this index is for humans:

- [component-developer](.claude/skills/component-developer/SKILL.md) — entry point for adding a new component. Picks the bucket (pure UI vs page-scoped block vs shared block vs site-wide composition) and delegates to the skills below.
- [usync-author](.claude/skills/usync-author/SKILL.md) — code-first DocumentType and Dictionary `.config` mechanics, GUID uniqueness, rename round-trip, bundler.
- [umbraco-datatypes](.claude/skills/umbraco-datatypes/SKILL.md) — picking/creating DataTypes; index of the editors tracked under `Brand.Web/uSync/v17/DataTypes/`.
- [api-types](.claude/skills/api-types/SKILL.md) — regenerating the typed Delivery API client (`mise run web:types`) after a schema change.
- [next-block](.claude/skills/next-block/SKILL.md) — rendering an element type (block) in Next: the `Blocks` registry, props from the generated types, images, links.
- [next-page](.claude/skills/next-page/SKILL.md) — making a new document type routable in Next: catch-all route, `pageTypes`, metadata, sitemap.
- [site-endpoint](.claude/skills/site-endpoint/SKILL.md) — site-wide data (header, footer, settings, dictionary) through `/api/site` and the React site context.

## Architecture

```
Browser ──► site (Next.js, apps/web, :3000)
              │  server-side fetch, tagged + cached
              ▼
            web (Umbraco, :8080)
              ├─ /umbraco/delivery/api/v2/...   pages, blocks, media metadata (Delivery API)
              ├─ /api/site                      culture, site name, logos, navigation
              ├─ /api/site/dictionary/{ns}      one dictionary namespace, e.g. Common
              ├─ /api/site/redirect?path=       Skybrud redirect lookup (after a 404)
              └─ /media/...                     media files, proxied by site at /media/...
```

- **Fetching** lives in one place: [apps/web/src/lib/umbraco.ts](apps/web/src/lib/umbraco.ts). Every call goes through its `get()`, which sets the Delivery API headers, the cache tags (`umbraco` + one of `content`/`site`/`dictionary`/`redirects`), draft mode, and redirect handling. Don't call `fetch` against Umbraco anywhere else.
- **Site-wide data** (`/api/site`) is fetched once in the root [layout.tsx](apps/web/src/app/layout.tsx) and held in [SiteProvider](apps/web/src/lib/site-context.tsx); client components read it with `useSite()`, server components get it as a prop. See the [site-endpoint skill](.claude/skills/site-endpoint/SKILL.md).
- **Pages** are one catch-all route, [`[[...slug]]/page.tsx`](apps/web/src/app/[[...slug]]/page.tsx): look up the path in the Delivery API, keep only routable doc types, render its block list through [Blocks](apps/web/src/components/blocks/Blocks.tsx).
- **Every route is dynamic** (`connection()` in the root layout) so runtime env vars (`UMBRACO_URL`, `SITE_URL`) are read at request time and the image can be built without a running Umbraco. Fetch-level caching (tags + `revalidate: 300`) is what keeps this cheap.

### Caching and revalidation

- Umbraco data is cached by Next's data cache for 300 s and tagged `umbraco`.
- On every Umbraco **save, publish, unpublish, move, sort or delete** of content, media or dictionary items, [RevalidateOnCacheRefreshHandler](Brand.Core/Notifications/RevalidateOnCacheRefreshHandler.cs) calls [RevalidationService](Brand.Core/Services/RevalidationService.cs), which POSTs to `Headless:RevalidateUrl` (Next's [/api/revalidate](apps/web/src/app/api/revalidate/route.ts)) with the `x-revalidate-secret` header and a body naming what changed (`{ kind, items: [{ key, changeTypes }] }`, or `{ kind: "dictionary", keys: ["Common.ReadMore"] }`). The POST runs in the background so a slow Next never blocks a save. Content and media use cache-refresher notifications, i.e. after Umbraco's own published cache is updated, so Next never refetches stale data. Dictionary uses the item saved/deleted/moved notifications, which carry the dotted key (its refresher only carries an int id).
- Next expires only the tags the change touched ([route.ts](apps/web/src/app/api/revalidate/route.ts)). Every fetch in `lib/umbraco.ts` carries `umbraco` plus its kind (`content`, `site`, `dictionary`, `redirects`); a page lookup also carries `path:/a/b` and one `under:/a` per ancestor; a dictionary namespace carries `dictionary:<ns>` (lowercase); the sitemap list carries `pages`.
  - Content publish of one node: looks the key up (uncached) and expires `path:<route>` + `site` + `pages`; a branch publish adds `under:<route>`.
  - Delete (`Remove`), unpublish (key no longer resolves), refresh-all, a bad key or more than 50 items: all `content` + `site`.
  - Media: `content` + `site`. Unknown body: `umbraco`.
  - Dictionary save or delete: `dictionary:<prefix>` for every dotted prefix of each key (`Common.Menu.Open` expires `common`, `common.menu`, `common.menu.open`). A rename, re-parent, move, no keys or more than 50: all `dictionary`.
- The 300 s timer is the safety net for a missed webhook, the old path of a moved or renamed page, and pages that embed another page through a picker. Seen in dev: a Next dev-server restart right after a publish served the old cache until a republish.

### Preview

The backoffice "Save and preview" button opens `Headless:SiteUrl/api/draft?secret=…&id=…&culture=…` ([NextPreviewUrlProvider](Brand.Core/Routing/NextPreviewUrlProvider.cs)). Next checks the secret, enables draft mode, looks the item up by key and redirects to its route. In draft mode `get()` sends `Preview: true` + the `Api-Key` header and skips the data cache. `/api/draft/disable` leaves draft mode.

### Redirects

- Renamed or moved pages: the Delivery API answers with a 301 to the new route (Umbraco's URL tracking). `get()` follows it as a Next `permanentRedirect`.
- Editor-managed redirects (Skybrud): only on a 404, the page calls `/api/site/redirect?path=` and redirects if a rule matches.

### SEO

- `generateMetadata` in the catch-all route maps each page through [lib/seo.ts](apps/web/src/lib/seo.ts): title, description, canonical, robots, Open Graph. SeoToolkit adds a `seoToolkit` object to Delivery API items (`SeoToolkit:Global:EnableDeliveryApiSupport` in appsettings.json); it only carries meta tags once SEO is enabled on the doc type in the backoffice. Without it, title falls back to `title` then the node name.
- [sitemap.ts](apps/web/src/app/sitemap.ts) and [robots.ts](apps/web/src/app/robots.ts) are generated from the Delivery API and `SITE_URL`.

### Media and images

Media URLs from the Delivery API (`/media/...`) are served by Next's [/media/[...path]](apps/web/src/app/media/[...path]/route.ts) route, a same-origin proxy to Umbraco. So `next/image` treats them as local images and resizes them itself; the browser never talks to Umbraco. Use `next/image` with `src={media.url}`, never a hand-built Umbraco URL.

### Typed API

[apps/web/src/api/](apps/web/src/api/) is generated by `@hey-api/openapi-ts` from the running Umbraco's Delivery API swagger. The swagger is typed per doc type thanks to `Umbraco.Community.DeliveryApiExtensions`, so `IApiElementModel` and `IApiContentResponseModel` are discriminated unions on `contentType`. Regenerate with `mise run web:types` after any doc type change. The folder is generated: never hand-edit it. See the [api-types skill](.claude/skills/api-types/SKILL.md).

## Headless configuration

| Setting | Where | Purpose |
| --- | --- | --- |
| `Headless:SiteUrl` | Umbraco (`Headless__SiteUrl`) | Public URL of the Next site; base of preview links. |
| `Headless:RevalidateUrl` | Umbraco (`Headless__RevalidateUrl`) | Next's `/api/revalidate`. In compose: `http://site:3000/api/revalidate`. |
| `Headless:Secret` / `HEADLESS_SECRET` | both (same value) | Signs revalidation webhooks and preview links. |
| `Umbraco:CMS:DeliveryApi:ApiKey` / `UMBRACO_API_KEY` | both (same value) | Lets Next read draft content in preview. |
| `UMBRACO_URL` | Next | Where Next reaches Umbraco (`http://web:8080` in compose, `http://localhost:28080` in dev). |
| `SITE_URL` | Next | Public site URL for canonical, sitemap, robots, Open Graph. |

- [appsettings.json](Brand.Web/appsettings.json) ships the `Headless` keys **empty**. Empty `SiteUrl`/`Secret` turns preview off; empty `RevalidateUrl` turns the webhook off. Dev values live in [appsettings.Development.json](Brand.Web/appsettings.Development.json) and the `web:dev` task env in `.mise.toml`.
- Prod values come from env vars (Coolify), mapped in [docker-compose.yml](docker-compose.yml) as `HEADLESS_SECRET`, `SITE_URL`, `UMBRACO_API_KEY`. Never commit real values.

## Database

- Default DB is SQLite, configured in [appsettings.json](Brand.Web/appsettings.json) via `umbracoDbDSN` + `|DataDirectory|`.
- In **dev** the DB file lives at `./data/Umbraco.sqlite.db` (host bind mount from [docker-compose.override.yml](docker-compose.override.yml), so the file is inspectable). `./data/` is gitignored — never commit it. In **prod** it lives on the named `umbraco-data` volume — no host bind, so a stray `./data` on the server can't shadow it and the backup sidecar mounts the same volume.
- Resetting the dev DB = stopping the stack and deleting `./data/Umbraco.sqlite.db*` (3 files: `.db`, `.db-shm`, `.db-wal`).
- **NEVER drop, delete, reset, overwrite, or otherwise destroy the database without an explicit, in-the-moment instruction from the user to do exactly that.** The SQLite file holds real authored content (pages, media, dictionary entries) that is **not** reproducible from the code-first schema — uSync imports doctypes/datatypes, not content. The local dev DB lives at `Brand.Web/umbraco/Data/Umbraco.sqlite.db` (non-Docker `mise run dev`); the Docker path is the `./data/` bind mount. Do not assume a "missing" DB — if you don't see it in one location, check the other before concluding it's a fresh install. Deleting it to "fix" a boot error, regenerate models, or get a clean slate is prohibited.
- SQLite means single-instance only. If horizontal scaling becomes a requirement, switch the connection string to SQL Server / PostgreSQL before scaling `web`. (`site` is stateless and can scale freely, but each replica has its own data cache, and the webhook reaches only one of them.)

### First-boot install (dev only)

- [appsettings.Development.json](Brand.Web/appsettings.Development.json) enables `Umbraco:CMS:Unattended:InstallUnattended` and seeds an admin user. This is required: with a `|DataDirectory|` SQLite connection string pre-configured, Umbraco's runtime state machine routes a missing DB to `BootFailed` (reason `InstallMissingDatabase`) instead of showing the install wizard — so unattended install is the only way to bootstrap dev.
- Dev admin: `admin@local` / `LocalDev1234!`. Change before exposing the dev container off-localhost.
- Production ([appsettings.Production.json](Brand.Web/appsettings.Production.json)) also runs unattended install, but ships `UnattendedUserPassword` **empty on purpose** — the template must not carry a known prod admin password. Supply it as `Umbraco__CMS__Unattended__UnattendedUserPassword` (Coolify env var / `docker compose` environment) before the first prod boot; leaving it blank fails the install loudly rather than silently creating a guessable admin.

## Dev loop

`mise run dev` runs Umbraco under `dotnet watch` (http://localhost:28080) and the Next dev server (http://localhost:3000) side by side, after bundling uSync. Escape hatches: `mise run dotnet:watch` and `mise run web:dev` for two terminals. Browse the site on :3000; use :28080/umbraco for the backoffice.

A new C# file (controller, handler, service) is a rude edit for hot reload: restart `dotnet watch` when it asks.

## Docker

- Two services, one [Dockerfile](Dockerfile):
  - `web` — target `runtime`: Umbraco. Build stage runs `mise run restore` + `mise run publish`.
  - `site` — target `site`: Next standalone server on `node:24-slim`. Build stage runs `mise run web:install` + `mise run web:build`. The image needs no running Umbraco to build.
- `docker-compose.yml` is the base and describes **production**: no published ports (only `expose` — Coolify's proxy reaches `site` over the compose network; route the public domain to `site:3000`, and the backoffice domain to `web:8080`), named volumes for data/logs/media, and a `cloud-cli` backup + health-check sidecar.
- `docker-compose.override.yml` is picked up automatically by a bare `docker compose up` and turns the stack into **local dev**: `dev` build target for `web` (`dotnet watch`, source bind mount), `./data` host bind for the SQLite file, published `28080:8080` and `23000:3000`, dev secrets, and `profiles: ["prod-only"]` on `cloud-cli` so local dev never pulls the private GHCR sidecar image. Coolify reads `docker-compose.yml` directly and never merges the override, so the sidecar still runs in prod.
- `docker-compose.local.yml` is opt-in (`docker compose -f docker-compose.yml -f docker-compose.override.yml -f docker-compose.local.yml up`) and `!override`s the port to 28081 for running a second checkout side by side.
- Compose env values are `${VAR:-}` in the base file (empty unless set) and concrete in the override — never put a real secret in either file.
- `ASPNETCORE_ENVIRONMENT` is deliberately **not** set in the image. Each compose file (and Coolify in prod) is the single source of truth for it.
- Don't bake runtime artefacts (DB, logs, media, schemas, `artifacts/`, `.next/`, `node_modules/`, the bundled uSync folders) into the image — they're excluded via [.dockerignore](.dockerignore) and regenerated inside the build stages.

## Release

[.github/workflows/release.yaml](.github/workflows/release.yaml) builds both images and pushes them to GHCR, tagged `latest` + the full commit SHA: `runtime` as `ghcr.io/<owner>/<repo>` and `site` as `ghcr.io/<owner>/<repo>-site`. It runs on a published GitHub Release and on manual `workflow_dispatch`; it uses the built-in `GITHUB_TOKEN`, so no extra secret is needed. Coolify pulls both images.

## Front end (Next.js, apps/web)

Next 16 (App Router, React 19), Tailwind v4, TypeScript strict, standalone output. Read [apps/web/AGENTS.md](apps/web/AGENTS.md) before writing Next code: this Next version differs from older training data, and its docs ship in `node_modules/next/dist/docs/`.

```
apps/web/src/
  app/
    layout.tsx               root layout: fetch site + Common dictionary, SiteProvider, Header/Footer
    [[...slug]]/page.tsx     every CMS page
    api/revalidate/          webhook target (POST, secret header)
    api/draft/               preview entry + /disable
    media/[...path]/         same-origin media proxy
    sitemap.ts, robots.ts
  api/                       GENERATED Delivery API types (mise run web:types) — don't edit
  components/
    blocks/                  one component per element type + the Blocks registry
    layout/                  Header (client), Footer (server)
    ui/                      pure UI (Button + buttonVariants)
  lib/
    umbraco.ts               all Umbraco fetching, cache tags, draft mode, redirects
    site-context.tsx         SiteProvider / useSite
    i18n.ts                  getT(namespace)
    seo.ts                   toMetadata, siteUrl
    link.ts, cn.ts, secret.ts
```

- **Server components by default.** Add `'use client'` only for interaction (Header's menu toggle). Data fetching happens on the server through `lib/umbraco.ts`.
- **Classes**: Tailwind inline. Compose with `cn()` ([lib/cn.ts](apps/web/src/lib/cn.ts): `clsx` + `tailwind-merge`). Use a `cva` variants helper only when a component has real reused variant logic, as [Button](apps/web/src/components/ui/Button.tsx) does — never as boilerplate.
- **Links** from Umbraco link pickers go through `linkHref()` ([lib/link.ts](apps/web/src/lib/link.ts)), which turns content routes into site paths and keeps external URLs.
- **Paths**: Umbraco routes end with `/`; the site's don't. Convert with `toSitePath()` wherever a route becomes a link or a canonical.
- **Dependencies**: `cd apps/web && npm install <pkg>`. Commit `package.json` and `package-lock.json` (the image uses `npm ci`).

## Umbraco specifics

- `UpgradeUnattended` is on, so migrations apply on boot.
- Generated schema files (`appsettings-schema*.json`, `umbraco-package-schema.json`) are gitignored — they regenerate on build.
- All Core service/notification registrations live in the single `RegisterCore(this IUmbracoBuilder)` extension in [Brand.Core/Extensions/](Brand.Core/Extensions/), called from [Program.cs](Brand.Web/Program.cs).
- **ModelsBuilder-generated files (`Brand.Core/Generated/*.generated.cs`) are off-limits**. Never rename, move, or hand-edit them. They're owned by the generator — overwritten on every regen (SourceCodeAuto runs on every doctype save in dev). They are tracked in git (no gitignore) so PRs show the model deltas. If a doctype rename breaks compile transiently, fix it by changing the source `.config` and waiting for MB to regen — don't shortcut by editing the generated file. C# uses them only in custom endpoints (e.g. `SiteController` reads `Models.HomePage`).

### New-model bootstrap ordering (IMPORTANT)

> **STOP — order is not optional.** When you add or change a doctype/property, do **NOT** write code that references the new/changed member until the app has booted once and regenerated. The order is strictly: **(1) edit `.config` → (2) `mise run usync:bundle` → (3) BOOT the app (`mise run dev`) and wait for the regenerated `*.generated.cs` → (4) `mise run web:types` to regenerate the TypeScript types → (5) ONLY THEN write the C# or TSX that consumes it.** Writing C# first breaks the build, which prevents the app from booting, which prevents the regen — a deadlock you then have to back out of (revert the C#, boot, restore it). Writing TSX first just fails the type-check until step 4.

`ModelsMode` is `SourceCodeAuto` (dev): generated models in `Brand.Core/Generated/` are written **by the running app**, not by `dotnet build`. So C# that references a *new or changed* model member cannot compile until the app has run once and regenerated the models. Build-first fails with `CS0234`/`CS0246`.

1. Author/edit the `.config` source under `Brand.Core/`.
2. `mise run usync:bundle` — flatten sources into `uSync/v17/ContentTypes/`.
3. **Run the app via `mise run dev`** so uSync imports the schema and MB regenerates `*.generated.cs`. A uSync startup import alone does **not** always force the `SourceCodeAuto` write; if models still don't appear, a content-type **Save** in the backoffice forces a full regen. If existing model-consuming C# blocks the build so the app can't boot, temporarily move those `.cs` aside, boot once, then restore them.
4. `mise run web:types` while Umbraco is running, so `apps/web/src/api` gets the new element/content types.
5. **Then** write the code. When a regen changes a generated model's **base class or interface list**, `dotnet watch` reports a hot-reload **rude edit** (`ENC0014`) and prompts to restart — answer yes / restart.

A fresh clone with no `data/` DB has no content models yet; the first `mise run dev` performs the unattended install and the initial generation. Committed generated models must match the configured `Umbraco:CMS:ModelsBuilder:ModelsNamespace` (`Brand.Core.Models`).

**Composition interfaces (`IXxx`) are generated lazily.** ModelsBuilder emits the interface for a composition **only once another doctype actually composes it**.

### Compositions consumed by element blocks must be `IsElement=true` (IMPORTANT)

ModelsBuilder **refuses to generate any models** if an element type (`IsElement=true`) composes a non-element type (`IsElement=false`). The whole generation aborts with:

```
Cannot generate model for type 'X' because it is an element type, but it is composed of 'Y' which is not.
```

So a composition's `IsElement` flag depends on **who consumes it**, not on the fact that it lives under `Compositions/`:

- A composition consumed only by **page/document types** (`IsElement=false`) — e.g. `Header`, `Footer`, `GlobalSettings` on a page — is itself `IsElement=false` (the classic site-wide mixin).
- A composition consumed by **element blocks** (`IsElement=true`) **must itself be `IsElement=true`**.

If a mixin is composed by both a page and an element block, make it `IsElement=true` (elements are the stricter constraint); a page can still compose an element type.

### Block editor labels use Umbraco Flavored Markdown (UFM), not `{{angular}}`

The pre-14 AngularJS backoffice rendered block-list/grid labels with `{{propertyAlias}}`. **That syntax is dead in Umbraco 14+ (incl. 17)** — it renders literally. The new backoffice uses **UFM**: `{=propertyAlias}` (shorthand for `{umbValue: propertyAlias}`), set in the Block List/Grid DataType's `"label"` JSON. Useful filters:

- `{=title | fallback:Untitled}` — default when empty
- `{=text | truncate:50}` / `{=text | wordLimit:5}` — length limits
- `{=body | stripHtml}` — **required** for a richtext property; UFM won't render raw richtext markup otherwise.

### No templates

Doc types have **no templates**. The Delivery API doesn't need them, and Next owns rendering. Don't add Razor views, `Views/` partials or uSync `Templates/` items; uSync's `TemplateHandler` stays disabled.

### Services — DI classes live in `Brand.Core/Services/` and are named `*Service`

- **Any class registered for DI** (anything you `builder.Services.Add*<...>()` in `RegisterCore`) is a **service**: put it in `Brand.Core/Services/<Name>Service.cs` with namespace `Brand.Core.Services`, name the class `<Name>Service`, and give it an `I<Name>Service` interface registered against it.
- **Name by what it does, not by mechanism** — e.g. `RevalidationService`, not `RevalidationWebhookHelper`.
- **Don't co-locate services with components.** Component folders hold only the `.config` (and its `Dictionary/`).
- Custom HTTP endpoints are controllers in `Brand.Core/Api/` (`[ApiController]`, route under `api/`). Keep them thin: logic goes in a service.

### Component taxonomy

Four buckets — pick by **scope** and **whether Umbraco backs it**. The schema lives under `Brand.Core/`; the render lives under `apps/web/src/components/`. The [component-developer skill](.claude/skills/component-developer/SKILL.md) owns the decision tree.

| Bucket | Schema (`Brand.Core/`) | Render (`apps/web/src/components/`) | Umbraco-backed? | Block-listable? | Example |
|---|---|---|---|---|---|
| **Pure UI** | — | `ui/<Name>.tsx` | No | No | [Button](apps/web/src/components/ui/Button.tsx) |
| **Page-scoped block** | `Components/<Page>/<Name>/<name>.config` | `blocks/<Name>.tsx` + `Blocks` registry | Yes, `IsElement=true` | Yes | [HeroBanner](Brand.Core/Components/HomePage/HeroBanner/) |
| **Shared block** | `Shared/<Name>/<name>.config` | `blocks/<Name>.tsx` + `Blocks` registry | Yes, `IsElement=true` | Yes (any page) | *(none yet)* |
| **Site-wide composition** | `Compositions/<Name>/<name>.config` | `layout/<Name>.tsx`, data via `/api/site` | Yes, `IsElement=false` mixin¹ | No | [Header](Brand.Core/Compositions/Header/), [Footer](Brand.Core/Compositions/Footer/), [GlobalSettings](Brand.Core/Compositions/GlobalSettings/) |

¹ `IsElement=false` only when consumed by page/document types. A composition consumed by element blocks must be `IsElement=true` — see above.

Rules:
- A block component takes the generated element model as props (`HeroBannerElementModel`) and is registered in [Blocks.tsx](apps/web/src/components/blocks/Blocks.tsx). The registry is typed over every element type, so a new element type without a component fails the type-check.
- Site-wide compositions are **not** read from the Delivery API page payload. Their data is shaped server-side in `SiteController` and reaches components through the site context.
- **Design-system radius/colour scale**: put tokens in Tailwind v4 `@theme` in [globals.css](apps/web/src/app/globals.css); stick to the defined steps.

## uSync

uSync folder is `Brand.Web/uSync/v17/`. Behaviour splits by environment.

- **Dev** ([appsettings.Development.json](Brand.Web/appsettings.Development.json)): `ImportAtStartup: "All"` + `ExportOnSave: "Settings"`. `ContentHandler`, `MediaHandler` and `DomainHandler` are disabled. `ContentTypeHandler` and `DictionaryHandler` are set to `Actions: "Import"` — they apply on startup but never write back, because doctypes and dictionary entries are code-first (authored in source under [Brand.Core/](Brand.Core/), bundled into the folder via `mise run usync:bundle`). Don't re-enable content/media/domains in dev — content, media and domain assignments live in the SQLite DB, not as files.
- **Prod** ([appsettings.json](Brand.Web/appsettings.json)): `ImportAtStartup: "None"` + `ExportOnSave: "All"`. Every backoffice save (content, media, dictionary, schema) writes uSync XML to disk — but that disk is ephemeral in prod (see `Prod uSync is image-baked` below). Operator triggers import manually after each deploy.

Tracked vs gitignored in `Brand.Web/uSync/v17/`:
- Tracked: `DataTypes/`, `Languages/`, `MediaTypes/`, `MemberTypes/`, `RelationTypes/`.
- Gitignored: `ContentTypes/` (DocumentTypes — code-first), `Dictionary/` (code-first starting items).

Code-first authoring:
- Use the [usync-author skill](.claude/skills/usync-author/SKILL.md). It enforces a mandatory GUID-uniqueness check before assigning any `Key` to a new DocumentType or Dictionary entry.
- Source files live under [Brand.Core/](Brand.Core/) organised as `{Components,Compositions,Shared,Pages}/<Name>/<name>.config`.
- `mise run usync:bundle` ([tools/usync-bundle.sh](tools/usync-bundle.sh)) wipes both `Brand.Web/uSync/v17/ContentTypes/` and `Brand.Web/uSync/v17/Dictionary/` and flat-copies every `*.config` under `Brand.Core/`, **routed by folder**: files under a `Dictionary/` folder go to `Dictionary/`, everything else to `ContentTypes/` (so source deletes propagate). Run after every doctype or dictionary change.

### Prod uSync is image-baked, not volume-mounted

The Docker image ships a complete `uSync/v17/`: the tracked handler folders plus the code-first `ContentTypes/` + `Dictionary/` generated inside the build stage by `mise run usync:bundle` (a `publish` dependency). There is deliberately **no `./usync` bind mount** — an empty host bind would shadow the image's shipped folder and a fresh import would have nothing to read. The operator triggers import manually after a deploy.

- **Runtime captures are ephemeral.** `ExportOnSave: "All"` writes into the container's own filesystem (`/app/uSync/v17/`), which is **lost on container recreation**. Authored *content* is safe in the SQLite DB on the persistent `umbraco-data` volume. If you need uSync file captures of prod-side changes, `docker cp` them out before recreating the container.
- **Schema updates ship in the next image.** Edit a `.config` under `Brand.Core/`, rebuild, and the new image carries the regenerated `ContentTypes/`/`Dictionary/` automatically.

## What not to commit

- `./data/` — dev runtime DB and Umbraco data
- `*.sqlite.db`, `*.sqlite.db-shm`, `*.sqlite.db-wal`
- `Brand.Web/umbraco/Logs/` and `Brand.Web/wwwroot/media/`
- `Brand.Web/uSync/v17/ContentTypes/` and `Brand.Web/uSync/v17/Dictionary/` — code-first artifacts (bundled from `Brand.Core/`)
- `artifacts/` — `mise run publish` output
- `apps/web/node_modules/`, `apps/web/.next/`
- `appsettings-schema*.json`, `umbraco-package-schema.json` — regenerated on every build, in any project
- Secrets of any kind. There are no env-var files checked in; add them to `.mise.local.toml` (gitignored) if you need per-developer overrides.

(`apps/web/src/api/` **is** committed, like the ModelsBuilder models, so PRs show type deltas and the image builds without a running Umbraco.)

## Localization (i18n)

Site text that isn't editor-authored content (UI chrome, labels, messages) is localized via **Umbraco Dictionary items**, code-first like DocumentTypes. Languages live in `Brand.Web/uSync/v17/Languages/` (`en-US` is currently the only/default language). A starter `Common.*` tree lives under [Brand.Core/Dictionary/](Brand.Core/Dictionary/).

**Authoring.** Dictionary `.config` files live in a `Dictionary/` folder co-located with the owning component, plus a global `Brand.Core/Dictionary/` for cross-cutting keys (`Common.*`). Keys are **dotted full paths** (`Common.ReadMore`); the namespace is the top-level parent item. Full schema and GUID rules are in the [usync-author skill](.claude/skills/usync-author/SKILL.md)'s `## Dictionary authoring`.

**Reading (Next).** `/api/site/dictionary/{ns}` returns the direct children of one namespace as `{ "Common.ReadMore": "Read more", ... }`. In a server component:

```tsx
const t = await getT('Common');
t('Common.ReadMore'); // a miss returns the key, rendered visibly
```

Fetch only the namespaces a page renders; each is cached separately and tagged `dictionary` + `dictionary:<ns>`, so editing `Common.ReadMore` refetches only `Common`. Pass strings to client components as props. The root layout loads `Common` for the header.

**Culture.** Every Umbraco call carries `Accept-Language` when a locale is given; `SiteController` falls back to the default language for unknown cultures, and `/api/site` reports the resolved `culture` (used for `<html lang>`). Never hardcode a culture or UI text.

**C# side.** `ILocalizer` and the DataAnnotations localizer in [Brand.Core/Localization/](Brand.Core/Localization/) still resolve dictionary keys for server-side code (e.g. validation messages in a future form endpoint).

**Adding a language.** Drop a language `.config` in `Languages/` and add one `<Translation Language="...">` line per dictionary item. Routing per locale in Next is not built yet.
