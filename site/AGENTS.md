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
