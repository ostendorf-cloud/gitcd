---
status: proposed
date: 2026-12-21
---

# Build the user docs with duxt for their own host

## Context

- Decision 0006 had the site render `docs/install.md`, `examples.md`, `commands.md` and
  `configuration.md` with a Go tool. Decision 0008 removed that tool with the nested module and
  named a duxt app on `docs.gitcd.ostendorf.cloud` as the home of the documentation.
- The skills for sites want user documentation as a duxt app in `apps/docs`, with its pages in
  `docs/`, on its own host.
- The owner decided on 2026-12-20 that the host is `docs.gitcd.ostendorf.cloud`, that the work
  builds the site only and that deploying it is a later infrastructure task.

## Options

- Keep the Markdown as plain files that GitHub renders, and link the `docs/` folder.
- Build the pages with duxt in `apps/docs`.

## Decision

Build the user docs with duxt in `apps/docs`, as a static export for
`https://docs.gitcd.ostendorf.cloud`.

- `docs/` has the duxt layout: `index.md`, numbered folders, numbered file names, `.navigation.yml`
  per folder and front matter on every page. Links between pages are absolute paths.
- `docs/concepts/` is not user documentation. It stays in `docs/` and the app leaves it out.
- `apps/docs` is a member of the pnpm workspace at the root and extends the duxt layer
  `@kirchdev/duxt` at an exact version from npm.
- The site and the README link to the docs host. The default of `docs_url` in the image and the
  chart is the host.
- English only. German pages are a later task.

## Consequences

- Page file names and link forms change. A link to a file outside `docs/` is a GitHub URL.
- The checks `check:docs-build` and `check:docs-report` join `check`, each with its own CI job.
- The layer has no list of folders to leave out. The app uses the glob of its draft pages for it,
  which the layer applies in a production build only.
- The host is not deployed yet. A release that publishes the site image before the host exists
  links to an address that does not answer. The old `/docs/...` addresses need a redirect in
  front of the site, as decision 0008 says.
- The last consequence of 0008 (`docs_url` points to the `docs/` folder on GitHub until the host
  exists) no longer holds.
