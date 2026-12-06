# site

The site at gitcd.ostendorf.cloud: a nested Go module with a Vue package in `site/web`, see
`docs/adr/0006-gitcd-site-nested-module.md`. Its Helm chart is `charts/gitcd-site/`, see
`charts/AGENTS.md`.

## Image

- `site/Dockerfile` builds the site image from the repository root, since it renders `README.md`
  and `docs/` itself.
- `task site:image:build` builds it as `gitcd-site:local`.
- `task site:image:smoke` runs `scripts/smoke-test-image.sh` on that image.
- `task test:chart-install` loads that image into a kind cluster and installs the chart with it,
  see `charts/AGENTS.md`.
- Both targets need a container engine, so they are CI only (`docker-build` and `chart-install`
  in `checks.yaml`) and not part of `check`.
- `publish.yaml` pushes `ghcr.io/ostendorf-cloud/gitcd-site` on `release: published`. That event
  fires because `release.yaml` publishes the draft with the App token, not `GITHUB_TOKEN`.

## Legal pages

- The pages are `ImprintView.vue` and `PrivacyView.vue` in `site/web/src/components/`, routed
  through `site.ts`, `App.vue` and `entry-server.ts`. They sit in the site shell, so they carry
  the header, the theme switch and the footer.
- The texts live in `site/web/src/legal/`, one German and one English component each. Both say
  the same, German in the formal address.
- The operator facts are not in the image. The chart sets them from its top level `operator`
  key, not `config.operator`, see `charts/AGENTS.md`. The server reads `OPERATOR_*` through govue's
  `operator.Load`, refuses to start without the five required ones, and `Inject` writes them
  as JSON into the `operator` meta tag of the prerendered imprint and privacy pages.
  `web/src/lib/operator.ts` reads the tag on the client. Without JavaScript the imprint shows
  no operator facts: that is the owner's decision, recorded in issue 42. Every text, German and
  English, imprint and privacy, then shows one line with `role="status"` that names nobody.
- The redirects (`/imprint`, `/privacy`, the German aliases) come from govue's
  `language.HandleLegal`. The site registers no terms page and no dispute resolution text.
- The texts state only what the site does. A change to logging, the rate limit, counting, a
  cookie or browser storage changes the text in the same pull request.
- `legal/legalTexts.test.ts` and `legal/languageStorage.test.ts` pin the clauses and the
  storage claim. `cmd/frontend/legal_test.go` pins the server claims on `Handler()`: log
  fields, no cookie, what the rate limit counts, what Umami receives and what it skips.
- Not provable from code, and stated on the owner's word, confirmed 2026-11-30: retention
  (30 days of logs, 14 months of Umami data plus 15 days of backups), Umami enabled in
  production, the operator contact data including the email. Nothing in the repository
  enforces them. Own hardware in Germany, the ingress log fields and TLS at the ingress are
  also the owner's word.
- `task site:web:prerender` runs `govue-check-legal` over the build.
- The owner reviews the texts before a release. They are not legal advice.
