# Brand.Web

A headless website template with two parts:

- **Umbraco 17** (.NET 10, `Brand.Web` + `Brand.Core`) is the CMS. It serves only APIs: the Delivery API and a few custom endpoints under `/api/site`.
- **Next.js 16** (`apps/web`) renders everything the visitor sees.

SQLite is the default database.

> The folder and assembly are named `Brand.Web` as a placeholder. Use `mise run clone-project <NewName> <DestinationPath>` to start a new project from this template. It copies the tracked tree, renames the placeholder, and runs `git init` for a fresh repo at the destination.

## Architecture

```
Browser ──► site (Next.js, apps/web, :3000)
              │  server-side fetch, tagged + cached
              ▼
            web (Umbraco, :8080)
              ├─ /umbraco/delivery/api/v2/...   pages, blocks, media metadata
              ├─ /api/site                      culture, site name, logos, navigation
              ├─ /api/site/dictionary/{ns}      one dictionary namespace
              ├─ /api/site/redirect?path=       editor-managed redirects
              └─ /media/...                     media files, proxied by site
```

- **Caching.** Next caches Umbraco responses for 300 s. Every save, publish, unpublish, move or delete in Umbraco calls Next's `/api/revalidate` webhook, which expires only the cached pages that change touched, so changes show up immediately.
- **Preview.** "Save and preview" opens the draft in Next.
- **SEO.** Metadata, the sitemap and robots.txt all come from the Delivery API.

[CLAUDE.md](CLAUDE.md) has the full details.

## Quick start

Prerequisites:

- [mise](https://mise.jdx.dev/)
- Docker Desktop, only for the containerised flow

```sh
mise install        # .NET 10 SDK + Node 24, pinned in .mise.toml
mise run setup      # .NET local tools + apps/web npm install
mise run dev        # Umbraco (dotnet watch) on :28080 + Next dev server on :3000
# - or -
mise run docker:up  # both services in Docker: Umbraco :28080, Next :23000
```

- **Site:** http://localhost:3000, or :23000 in Docker.
- **Backoffice:** http://localhost:28080/umbraco.
- **First boot:** Umbraco installs unattended. The dev admin is `admin@local` / `LocalDev1234!`; see [appsettings.Development.json](Brand.Web/appsettings.Development.json).
- **Later boots:** migrations apply automatically.

## Project layout

```
Brand.Web/           Umbraco host (Program.cs, appsettings, tracked uSync folders)
Brand.Core/          doctype/dictionary .config sources, API controllers, services, generated models
apps/web/            Next.js app (App Router, Tailwind v4, generated Delivery API types in src/api)
data/                dev SQLite DB in Docker (host bind mount, gitignored)
artifacts/           `mise run publish` output (gitignored)
tools/               repo automation (bash, called from mise tasks)
Dockerfile           targets: runtime (Umbraco), dev (dotnet watch), site (Next standalone)
docker-compose.yml           production: expose-only, named volumes, backup sidecar
docker-compose.override.yml  picked up automatically for dev (dotnet watch, bind mounts, :28080 / :23000)
docker-compose.local.yml     opt-in port override (28081) for a second checkout
```

## Database

SQLite is configured in [appsettings.json](Brand.Web/appsettings.json) through Umbraco's `umbracoDbDSN`, with `|DataDirectory|` substitution. The file is in a different place for each way of running:

| How you run | Database file |
| --- | --- |
| Host-native (`mise run dev`) | `Brand.Web/umbraco/Data/Umbraco.sqlite.db` |
| Docker dev | `./data/Umbraco.sqlite.db`, a host bind mount |
| Production | the named `umbraco-data` volume, which the `cloud-cli` backup sidecar also mounts |

The database holds authored content that cannot be rebuilt from code. Back it up before resetting it. Never commit it.

SQLite is single-instance only. To scale `web` past one replica, first switch the connection string to SQL Server or PostgreSQL.

## Common tasks

All tasks are defined in [.mise.toml](.mise.toml).

| Task | Purpose |
| --- | --- |
| `mise run dev` | Umbraco + Next with hot reload |
| `mise run dotnet:watch` / `mise run web:dev` | each half on its own, for two terminals |
| `mise run build` | debug build of Umbraco + production build of Next |
| `mise run publish` | Release publish of Umbraco into `artifacts/publish` (used by the Docker build) |
| `mise run web:build` | Next standalone build (used by the Docker build; needs no running Umbraco) |
| `mise run web:types` | regenerate `apps/web/src/api` from the running Umbraco's swagger |
| `mise run web:lint` / `mise run web:typecheck` | ESLint / `tsc --noEmit` for the Next app |
| `mise run usync:bundle` | flatten `Brand.Core/**/*.config` into `uSync/v17/ContentTypes/` + `Dictionary/` |
| `mise run format` / `mise run format:check` | csharpier + Prettier (check is the CI gate) |
| `mise run docker:up` / `docker:down` / `docker:logs` | the compose stack |
| `mise run clone-project <Name> <Dest>` | clone this template under a new name |

## Deploying

[.github/workflows/release.yaml](.github/workflows/release.yaml) builds two images and pushes both to GHCR:

- `runtime` (Umbraco) as `ghcr.io/<owner>/<repo>`
- `site` (Next) as `ghcr.io/<owner>/<repo>-site`

Coolify runs [docker-compose.yml](docker-compose.yml). Route the public domain to `site:3000` and the backoffice domain to `web:8080`.

Set these environment variables:

- `HEADLESS_SECRET`
- `UMBRACO_API_KEY`
- `SITE_URL`
- `Umbraco__CMS__Unattended__UnattendedUserPassword`, before the first boot

## Cloning the template into a new project

```sh
mise run clone-project Acme.Site ../acme-site
```

This command does three things:

1. Copies the tracked tree (`git archive HEAD`) into the destination. It leaves out `.git`, `bin/`, `obj/`, `node_modules/` and runtime data.
2. Rewrites every `Brand` / `brand` form in text files, including `Brand.Web`, `brand.site` and the npm package name. It then renames the `Brand.*` folders and `.csproj` files.
3. Initialises a fresh git repo at the destination. It does not commit, so review the result and commit it yourself.

Then set up the new project:

```sh
cd ../acme-site
mise install
mise run setup
mise run dev
```
