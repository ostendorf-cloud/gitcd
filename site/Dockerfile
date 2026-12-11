# syntax=docker/dockerfile:1@sha256:572cebbc2b15e6f84c077742952674889cb63cd5e9b80abdffcbe587b6f19183

# This file builds the site image, the frontend of site/cmd/frontend. The build
# context is the repository root, not site/: the documentation pages are
# rendered from README.md and docs/ at build time, so those files must be in
# the context. Build it with
#
#   docker build -f site/Dockerfile .
#
# or "task site:image:build". The image carries the documentation of the commit
# it was built from, which for a release is the release tag.

# Docs stage: renders README.md and docs/ to the JSON file the pages import,
# the same step "task site:docs" runs locally. It reads the whole repository
# root, since a relative link from a document to another file in the repository
# is checked against the files that exist. Only this stage depends on the
# context beyond site/, and the web stage copies the one file it produces, so a
# change that leaves the rendered pages as they were reuses the web stage's
# cache.
#
# Digest for golang:1.27.4-bookworm is the multi-platform image index
# (linux/amd64, linux/arm64, linux/386, linux/arm/v7, linux/ppc64le),
# matching mise.toml's pinned Go patch exactly; the same digest the sibling
# sites pin. Re-resolve with
# "docker buildx imagetools inspect golang:1.27.4-bookworm" if this patch
# version ever moves. That command reports the index digest below.
FROM golang:1.27.5-bookworm@sha256:d4287285014a0f2664e06158c254c19ac707abbdc2120e66cf6a5b6b6d29ed8f AS go-deps

WORKDIR /src/site

COPY site/go.mod site/go.sum ./
RUN go mod download

FROM go-deps AS docs

COPY . /src/
RUN go run ./cmd/docsgen -root /src -out /out/docs.json

# Node stage: builds the Vue bundle and writes the prerendered pages into it,
# site/cmd/frontend/dist, the same path "task site:web:build" and
# "task site:web:prerender" write to locally. The Go build stage below only
# copies that directory out, never runs Node itself.
#
# The pages, the sitemap and robots.txt carry the origin in
# site/web/src/site.ts, https://gitcd.ostendorf.cloud: the image is built for
# one production origin.
#
# Digest for node:26.13.1-bookworm-slim is the multi-platform image index
# (linux/amd64, linux/arm64, linux/ppc64le), the same digest the sibling sites
# pin. Re-resolve with
# "docker buildx imagetools inspect node:26.13.1-bookworm-slim" if this patch
# version ever moves. That command reports the index digest below.
FROM node:26.15.0-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f AS web

WORKDIR /src/site/web

# corepack no longer ships with Node: the Node.js TSC voted to stop bundling it
# by default starting with Node.js 25 (nodejs/corepack#722). npm still ships,
# so npm installs corepack first, then corepack installs the pinned pnpm
# version below, the exact one mise.toml's "pnpm" tool resolves to, so the
# lockfile this stage reads was written by the same pnpm a local "task setup"
# installs. Renovate updates PNPM_VERSION through the regex manager in
# renovate.json, in the same pull request as the mise.toml pin (group "pnpm").
# renovate: datasource=npm depName=pnpm
ARG PNPM_VERSION=12.29.0
RUN npm install -g corepack@0.36.0 && corepack enable && corepack prepare "pnpm@${PNPM_VERSION}" --activate

COPY site/web/package.json site/web/pnpm-lock.yaml site/web/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY site/web/ ./
COPY --from=docs /out/docs.json src/generated/docs.json

# The build writes to ../cmd/frontend/dist, which the prerender then fills.
RUN pnpm run build && pnpm run prerender

# Build stage for cmd/frontend: a fully static binary (CGO_ENABLED=0), so the
# runtime stage needs no libc. go:embed fails on an empty directory, so the Node
# stage's output has to exist before this COPY.
FROM go-deps AS build

COPY site/cmd/frontend/ cmd/frontend/
COPY site/internal/ internal/
COPY --from=web /src/site/cmd/frontend/dist cmd/frontend/dist

RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/frontend ./cmd/frontend

# Runtime stage: distroless/static-debian12 carries only a minimal root
# filesystem, ca-certificates and tzdata, no shell, no package manager.
# ca-certificates is what page view counting needs when Umami is reached over
# https. The ":nonroot" tag already runs as uid/gid 65532, not root.
#
# Digest for gcr.io/distroless/static-debian12:nonroot is the multi-platform
# image index (linux/amd64, linux/arm64, linux/arm/v7, linux/s390x,
# linux/ppc64le), the same digest the sibling sites pin; re-resolve with
# "docker buildx imagetools inspect gcr.io/distroless/static-debian12:nonroot"
# if this needs refreshing. That command reports the index digest below.
FROM gcr.io/distroless/static-debian12:nonroot@sha256:afa5c872c891853ca7fcf1f12c3edb23f7eeef36189728842dd51042ff57f7ab

COPY --from=build /out/frontend /usr/local/bin/frontend

# Matches the public listener and govue's admin listener (health, readiness,
# metrics); see site/internal/frontendconfig.
EXPOSE 8080
EXPOSE 8081

# Numeric, not "nonroot:nonroot": the uid/gid the base image's own nonroot
# user resolves to, in the form every container runtime can resolve without
# reading /etc/passwd.
USER 65532:65532

ENTRYPOINT ["/usr/local/bin/frontend"]
