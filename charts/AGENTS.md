# charts

`charts/gitcd-site/` is the Helm chart of the site image built from `build/site/Containerfile`,
the prerendered Nuxt site in `apps/site` on the `static-server` base image. The
CLI has no chart: it ships as release archives.

## Shape

- One workload: a `Deployment`, `Service`, `ServiceAccount` and `NetworkPolicy`, plus an
  optional `Ingress` or `HTTPRoute`, one file per kind under `templates/`.
- The image defaults to the chart's `appVersion` as tag. `release-me.yaml` stamps `version`
  and `appVersion` of `Chart.yaml` with the release version, and `publish.yaml` pushes the
  chart to `oci://ghcr.io/ostendorf-cloud/charts` after the image is merged.
- Ingress and HTTPRoute are mutually exclusive and both default off. The chart names no host.
- Every render-time `fail` guard sits in `templates/deployment.yaml`, the one template that
  always renders, except the two `httpRoute.parentRefs` guards in `templates/httproute.yaml`.
- The site holds no secret, so no template references a `Secret`.
- The page is built once and `static-server` writes the run-time values into it. The chart
  renders them as `STATIC_SERVER_PUBLIC_URL` (`publicUrl`) and `STATIC_SERVER_VAR_*`
  (`repositoryUrl`, `docsUrl`, `imprintUrl`, `privacyUrl`), top level keys like in every site
  chart. A variable is always set, also empty: an empty value removes the link, and only an
  empty variable removes the default of the image. `imprintUrl` and `privacyUrl` have no
  default and no address of the central legal site sits in this repository. The cases are in
  `tests/deployment_test.yaml`.
- The server listens on `service.port` (`STATIC_SERVER_LISTEN_ADDR`, 3000) and serves metrics on
  `service.metricsPort` (`STATIC_SERVER_METRICS_LISTEN_ADDR`, 9091). The probes use `/healthz`
  on the public port. The container runs as 65532 with a read-only root file system.
- Removed in the move to `static-server`: `operator.*`, `config.umami.*`,
  `config.trustedProxyCidrs`, `config.siteUrl` and `service.adminPort`. The schema refuses them,
  so a deployment values file must drop them in the same change. The commit is `feat!`.

## NetworkPolicy

- `templates/networkpolicy.yaml` renders through the `ostendorf-netpol` library chart, a
  dependency of `Chart.yaml` from `oci://ghcr.io/ostendorf-cloud/charts`. It keeps the target
  list and the port derivation and holds no copied template. A helper missing from the library
  is raised in `ostendorf-cloud/charts`, not added here.
- The values follow the contract of the library: `enabled` defaults to true, `dns.to` is a raw
  peer list, `extraIngress` and `extraEgress` are appended as they are. With the defaults it
  allows DNS egress only and admits the metrics port to the namespace `monitoring`.
- The chart always passes an ingress list, so `Ingress` is always a policy type. The two
  ingress sources are peer lists too. An empty `ingressController.from` renders no rule. The
  metrics rule always renders through `ostendorf-netpol.scraperRule` from `networkPolicy.scraper.from`,
  and an empty list fails the render.
- `templates/servicemonitor.yaml` is the reference ServiceMonitor of the library, copied with this
  chart's helper names, since a library chart renders no CRD. It is off by default
  (`metrics.serviceMonitor.enabled`) and scrapes the Service port `metrics`, path `/metrics`.
- A route with the policy on needs `networkPolicy.ingressController.from`, or the render fails.
- The dependency is built with `helm dependency build charts/gitcd-site`, which `task` does for
  every chart target. No `Chart.lock` is tracked and `charts/gitcd-site/charts/` is ignored.

## Checks

- `task check:chart-lint` lints the default values and each documented combination.
- `task check:chart-unittest` runs helm-unittest. A render-time `fail` needs a `failedTemplate` case.
- `task check:chart-kubeconform` validates the rendered output. It downloads the Kubernetes
  schemas and the CRDs catalog for `HTTPRoute`, so it fails offline. It is in `check` all the
  same: run the other targets by name without a network.
- `task check:chart-install` is the install test, CI only (`chart-install` job), not in `check`.
  `scripts/test-chart-install.sh` builds the chart dependencies, creates a kind cluster, loads
  the image of `site:image:build`, runs `helm install --wait` with the values of the site and
  probes the pod through `kubectl port-forward` with the checks of `scripts/smoke-test-image.sh`. It
  deletes the cluster on every exit. `kind` and `kubectl` are pinned in `mise.toml`. The chart
  has no `helm test`.
- `helm-unittest` is pinned in `mise.toml` through the generic `github:` backend, since it
  is not in the mise registry and `helm plugin install <url>` is forbidden by the baseline.
  `task check:chart-unittest` links it into `.task/helm-plugins` and sets `HELM_PLUGINS`.
- A change to `values.yaml` changes `values.schema.json` and the values table in the chart
  `README.md` with it.
