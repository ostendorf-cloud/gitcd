---
status: proposed
date: 2026-12-20
---

# Serve the landing site from static-server

## Context

- Decision 0006 put the site in a nested Go module `site/`, with a Vue package, a govue server,
  Umami counting, its own imprint and privacy texts, and the documents rendered into the pages.
- The skills for sites now fix another layout: a prerendered Nuxt app in `apps/site`, an image in
  `build/site/Containerfile` on the `static-server` base, documentation in an app of its own on
  its own host, and legal pages on the central legal site.
- `ostendorf.dev` already runs on that layout.

## Options

- Keep 0006 and bring the Vue site closer to the skills page by page: the nested module, the
  operator settings and the Umami code stay.
- Move the site to the layout of the skills and drop what it replaces.

## Decision

Move the site to the layout of the skills.

- The site is `apps/site` (Nuxt 4, prerendered) with `build/site` on the static-server base image.
- The documentation leaves the site. It becomes a duxt app on `docs.gitcd.ostendorf.cloud`
  (task 255). The header links to it through the run-time setting `docs_url`.
- The imprint and the privacy policy live on the central legal site. The footer links to them
  through the run-time settings `imprint_url` and `privacy_url`. The repository holds no legal text.
- The site does no counting.
- The nested Go module `site/` is removed. The CLI module is the only Go module.

## Consequences

- Record 0006 is superseded. Records move from `docs/adr/` to `decisions/`.
- The chart `gitcd-site` loses `operator.*`, `config.umami.*` and `config.trustedProxyCidrs`. The
  deployment values change at the same time: a breaking change of the chart.
- static-server does no rule based redirects. The old addresses (`/de/…`, `/en/…`, `/docs/…`,
  `/imprint`, `/privacy`) need a redirect in front of the site, in the infrastructure repository.
- Until the docs host exists, `docs_url` points to the `docs/` folder on GitHub.
