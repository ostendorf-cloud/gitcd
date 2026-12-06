# gitcd site

## Problem

- gitcd has a README and reference pages in `docs/`, and no page a person finds before cloning
  the repository.
- Issue 42 asks for `gitcd.ostendorf.cloud` to carry a landing page, the documentation and worked
  examples.
- A second copy of the reference text would drift from `docs/`, which stays canonical.
- The shared web library and the sibling sites already settle most of the build, so a private
  choice here would add a third pattern to keep in step.

## Goals

- `gitcd.ostendorf.cloud` serves a landing page with everything the README carries.
- The command reference, the configuration reference and the install guide on the site are
  rendered from `docs/*.md` at build time, never copied.
- The worked examples for cloning, the profile per remote and the shell integration live in
  `docs/examples.md`, so the repository and the site read one text.
- The site offers light and dark mode, a footer on every page, its own imprint and privacy
  pages in German and English, and no dispute resolution text.
- A broken link between two documents fails the build, not the reader.
- The DNS record, the Ingress host and the Umami website are recorded for the infrastructure
  repository.

## Non goals

- The site is not the canonical documentation. The files in `docs/` stay canonical.
- No German translation of the documentation. The interface is German and English, the
  documents are English.
- No search, no versioned documentation, no blog, no contact form.
- No change to the CLI, its dependencies or its release pipeline.

## Approach

- The site lives in `site/`, a nested Go module next to the CLI. The root module keeps its
  standard library plus `gopkg.in/yaml.v3` constraint.
- A small Go tool in `site/` renders `README.md` and the documents named in a fixed list to HTML
  fragments with goldmark. It rewrites links between documents to site routes and fails on a
  link or an anchor that points nowhere.
- A Vue and Vite package in `site/web/` builds the pages, one component per page and no client
  router, the shape of govue's example site. Prerendering runs through `govue-prerender`.
- A Go server in `site/` serves the embedded build through govue's `frontend` package. It
  brings the security headers, the language redirect, the legal aliases, the favicon files,
  Umami page counting and a second listener for the probes.
- The imprint and privacy texts are the site's own, written in `site/web/src/legal/`, and the
  owner reviews them before the site goes live.
- One image, `ghcr.io/ostendorf-cloud/gitcd-site`, built from `site/Dockerfile`. A Helm chart
  in `charts/gitcd-site/` deploys it with a NetworkPolicy and the Umami egress rule, rendered by
  the shared `ostendorf-netpol` library chart.
- A separate workflow builds and publishes the image for linux/amd64 and linux/arm64. The
  `checks.yaml` workflow gains one job per new task target.

## Alternatives

- A separate repository for the site. It needs a copy of `docs/` or a fetch at build time, and
  it breaks the link between a documentation change and the page that shows it.
- A static site generator such as MkDocs or Hugo. It adds a toolchain no sibling site uses,
  and it cannot reuse govue's theme, legal pages, language redirects or analytics.
- GitHub Pages. It serves static files only, so the legal aliases, the locale redirect, the
  security headers and Umami page counting are all missing, and the host is outside the cluster.
- A Go server that renders Markdown on every request. It needs no Node build, but it also gives
  up the prerendered pages and the shared components, and it adds request time work.
- A Markdown renderer in TypeScript during the prerender. It matches the stack, but it adds a
  package to the lockfile, and the Go tool already reads the same files with a library the
  organisation uses.

## Open questions

- Same repository or a separate one. This concept builds in the same repository. The owner
  decides.
- Which tag the image follows. A tag of the CLI release shows the documentation of that
  release. The `main` branch shows unreleased commands. The workflow is written for the release.
- Whether the draft release that `release.yaml` publishes with an app token starts a workflow on
  `release: published`. The sibling sites rely on it. Nobody checked it here.
- The Umami website id, the `TRUSTED_PROXIES` ranges, the ingress controller namespace and the
  Gateway name. The owner or the infrastructure repository supplies them.
- Resolved: the operator reaches the legal pages without JavaScript. The deployment supplies the
  operator through the `OPERATOR_*` variables. The prerendered pages hold tokens, and the server
  fills them at start through govue's `operator.Fill`, next to `Inject`. The build holds no
  operator fact. Details in `site/AGENTS.md`.
- The govue version. The Go module pins `v0.16.0`. The npm package pins `v0.12.0`: govue's web
  package ships no operator helper, so the two need not match.

## Related

- `docs/adr/0006-gitcd-site-nested-module.md`
- `docs/concepts/gitcd.md`
