---
status: superseded
superseded_by: 0008-landing-site-on-static-server
date: 2026-11-30
---

# 6. Build the site as a nested Go module in this repository

## Context

- Issue 42 asks for a landing page with the documentation at `gitcd.ostendorf.cloud`.
- `docs/` stays canonical, so the site must read those files and not copy them.
- The root module allows the standard library and `gopkg.in/yaml.v3` only. A web server, govue
  and a Markdown library do not fit there.
- The sibling sites serve a prerendered Vue build from a Go server built on govue's `frontend`
  package.
- A site that shows the documentation of a release has to be built from the same tag.

## Decision

The site is a second Go module in `site/` with its own `go.mod`, Vue package and image, built
from the same repository as the CLI.

- The nested module keeps every site dependency out of the CLI's `go.mod`.
- The build reads `README.md` and `docs/*.md` from the repository root, so the site has no copy.
- The server is govue's `frontend` package with the embedded prerendered build, as in the
  sibling sites.
- The Go tool renders Markdown with goldmark and checks every link between documents.
- The image is built from the release tag and published to `ghcr.io/ostendorf-cloud/gitcd-site`.

## Consequences

- Two `go.mod` files exist. `go test ./...` at the root skips `site/`, so the site has its own
  task targets and CI jobs.
- Renovate manages a second Go module and a pnpm lockfile for this repository.
- A documentation fix reaches the site with the next release, not on merge.
- `site/` holds `.go` files, so the license header checks cover them.
- The documents are English only. The interface around them is German and English.
- The imprint and privacy texts become content this repository owns and the owner must review.

## Alternatives

- A separate site repository. It needs a copy or a fetch of `docs/`, and a documentation change
  and its page no longer share a pull request.
- MkDocs or Hugo. They add a toolchain no sibling site uses and cannot reuse govue's theme and
  legal page handling.
- GitHub Pages. It serves no redirects, headers or page counting, so the owner rules for
  websites cannot be met there.
- Adding govue and goldmark to the root module. It breaks the dependency constraint of the CLI.

## Related

- `docs/concepts/gitcd-site.md`
