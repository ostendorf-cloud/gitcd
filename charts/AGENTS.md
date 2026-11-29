# charts

`charts/gitcd-site/` is the Helm chart of the site image built from `site/Dockerfile`. The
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
- The imprint and privacy facts are page content in the image, not values. Do not add values
  for them.

## NetworkPolicy

- `enabled` defaults to true, unlike the sibling charts. With the defaults it admits no
  ingress and allows no egress.
- A route with the policy on needs `networkPolicy.ingressController`, or the render fails.
- Egress renders only while `config.umami.url` is set, then DNS plus Umami, and the render
  fails without a Umami destination.

## Checks

- `task lint:helm` lints the default values and each documented combination.
- `task test:helm` runs helm-unittest. A render-time `fail` needs a `failedTemplate` case.
- `task validate:kubeconform` validates the rendered output. It downloads the Kubernetes
  schemas and the CRDs catalog for `HTTPRoute`, so it fails offline. It is in `check` all the
  same: run the other targets by name without a network.
- `task test:chart-install` is the install test, CI only (`chart-install` job), not in `check`.
  `scripts/test-chart-install.sh` creates a kind cluster, loads the image of `site:image:build`,
  runs `helm install --wait` with the default values and probes the pod through
  `kubectl port-forward` with the checks of `scripts/smoke-test-image.sh`. It deletes the cluster
  on every exit. `kind` and `kubectl` are pinned in `mise.toml`. The chart has no `helm test`.
- `helm-unittest` is pinned in `mise.toml` through the generic `github:` backend, since it
  is not in the mise registry and `helm plugin install <url>` is forbidden by the baseline.
  `task test:helm` links it into `.task/helm-plugins` and sets `HELM_PLUGINS`.
- A change to `values.yaml` changes `values.schema.json` and the values table in the chart
  `README.md` with it.
