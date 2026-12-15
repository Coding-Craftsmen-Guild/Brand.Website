# syntax=docker/dockerfile:1

ARG DOTNET_VERSION=10.0

# ---------- tools ----------
# mise is the single source of truth for build steps (tool versions, uSync bundling,
# NuGet restore, publish, the Next.js build). Docker's only job in the build stages is
# to host the environment mise runs in and hand the output to a runtime stage — no
# npm/dotnet/usync command is written twice. Both build stages share this toolchain layer.
FROM debian:bookworm-slim AS tools
WORKDIR /src

RUN apt-get update \
    && apt-get install -y --no-install-recommends curl bash ca-certificates git libicu72 \
    && rm -rf /var/lib/apt/lists/*

RUN curl https://mise.run | sh \
    && mv /root/.local/bin/mise /usr/local/bin/mise

# Non-interactive builds can't answer mise's config-trust / confirmation prompts.
ENV MISE_YES=1

# Toolchain layer: only invalidated when tool versions in .mise.toml change.
COPY .mise.toml ./
RUN mise install

# ---------- build (Umbraco) ----------
FROM tools AS build

# Restore layer: only invalidated when dependency manifests change, so a source-only
# edit doesn't force a re-download of NuGet packages.
COPY Directory.Packages.props ./
COPY Brand.Web/Brand.Web.csproj ./Brand.Web/
COPY Brand.Core/Brand.Core.csproj ./Brand.Core/
RUN mise run restore

# Full source, then the one mise task that owns the rest of the pipeline. `publish`
# depends on usync:bundle + restore, so this is deliberately the only build RUN left;
# restore is a warm no-op thanks to the layer above.
COPY . .
RUN mise run publish

# ---------- site-build (Next.js) ----------
FROM tools AS site-build

COPY apps/web/package.json apps/web/package-lock.json ./apps/web/
RUN --mount=type=cache,target=/root/.npm mise run web:install

# `next build` needs no running Umbraco: every route renders per request.
COPY apps/web ./apps/web
RUN --mount=type=cache,target=/root/.npm mise run web:build

# ---------- dev ----------
# Used by docker-compose.override.yml: source is bind-mounted in and dotnet watch
# reloads on edit. No build steps run at image-build time — there's nothing to build
# until source is mounted at container start — so this stays a thin SDK shell.
FROM mcr.microsoft.com/dotnet/sdk:${DOTNET_VERSION} AS dev
WORKDIR /src

ENV DOTNET_CLI_TELEMETRY_OPTOUT=1 \
    DOTNET_NOLOGO=1 \
    ASPNETCORE_URLS=http://+:8080 \
    DOTNET_USE_POLLING_FILE_WATCHER=1
EXPOSE 8080

# CMD (not ENTRYPOINT) so a compose-level command cleanly replaces it instead of
# appending. `--no-launch-profile` keeps launchSettings.json's HTTPS/applicationUrl
# from overriding the container's ASPNETCORE_URLS (no HTTPS dev cert in-container).
CMD ["dotnet", "watch", "--non-interactive", "--project", "Brand.Web/Brand.Web.csproj", "run", "--no-launch-profile"]

# ---------- runtime ----------
# Production image: aspnet base + published output, non-root. ASPNETCORE_ENVIRONMENT
# is intentionally NOT set here — docker-compose.yml supplies it locally and Coolify
# supplies it in production, per environment, never baked into the image.
FROM mcr.microsoft.com/dotnet/aspnet:${DOTNET_VERSION} AS runtime
WORKDIR /app

# Pre-create the Umbraco writable paths owned by the non-root app user — compose/
# Coolify mount volumes here, which would otherwise be root-owned and unwritable.
RUN mkdir -p umbraco/Data umbraco/Logs wwwroot/media && chown -R $APP_UID:$APP_UID /app

COPY --from=build --chown=$APP_UID:$APP_UID /src/artifacts/publish ./

USER $APP_UID
ENTRYPOINT ["dotnet", "Brand.Web.dll"]

# ---------- site ----------
# Next.js standalone server. UMBRACO_URL (and the preview/revalidate secrets in later
# phases) come from compose/Coolify at runtime, never baked into the image.
FROM node:24-slim AS site
WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1

COPY --from=site-build --chown=node:node /src/apps/web/.next/standalone ./
COPY --from=site-build --chown=node:node /src/apps/web/.next/static ./.next/static

USER node
EXPOSE 3000
CMD ["node", "server.js"]
