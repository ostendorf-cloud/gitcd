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
- The imprint and privacy texts are page content in the image. The operator they name is not:
  `operator.*`, a top level key like in every site chart, renders the `OPERATOR_*` variables
  govue's `operator` package reads. The five required fields use `required` over `trim` in
  `templates/deployment.yaml`, so the render fails without them, and every suite that renders it
  loads `tests/values/operator.yaml`. The old key `config.operator` fails the render with the
  rename. The values are public page content, not secrets. The cases are in
  `tests/operator_test.yaml`.

## NetworkPolicy

- `templates/networkpolicy.yaml` renders through the `ostendorf-netpol` library chart, a
  dependency of `Chart.yaml` from `oci://ghcr.io/ostendorf-cloud/charts`. It keeps the target
  list and the port derivation and holds no copied template. A helper missing from the library
  is raised in `ostendorf-cloud/charts`, not added here.
- The values follow the contract of the library: `enabled` defaults to true, `dns.to` and
  `umami.to` are raw peer lists where an empty list opens the port only, `extraIngress` and
  `extraEgress` are appended as they are. With the defaults it allows DNS egress only and
  admits the admin port to the namespace `monitoring`.
- The chart always passes an ingress list, so `Ingress` is always a policy type. The two
  ingress sources are peer lists too. An empty `ingressController.from` renders no rule. The
  admin rule always renders through `ostendorf-netpol.scraperRule` from `networkPolicy.scraper.from`,
  and an empty list fails the render.
- `templates/servicemonitor.yaml` is the reference ServiceMonitor of the library, copied with this
  chart's helper names, since a library chart renders no CRD. It is off by default
  (`metrics.serviceMonitor.enabled`) and scrapes the Service port `admin`, path `/metrics`.
- A route with the policy on needs `networkPolicy.ingressController.from`, or the render fails.
- `config.trustedProxyCidrs` is required while a route is on, and lists the controller or
  Gateway pods, not the whole pod range. A value of only commas and whitespace counts as empty.
  The helper `gitcd-site.trustedProxies` is the one test of that: the route guard and the
  `TRUSTED_PROXIES` variable both call it, so a refused value never renders. The cases are in
  `tests/guards_test.yaml` and `tests/deployment_test.yaml`.
- `values.schema.json` refuses a prefix length 0 (`not.pattern` `/0+([^0-9]|$)`). Any non
  digit ends the prefix, since the site trims whitespace of every kind around an entry. The
  cases are in
  `tests/trusted_proxies_schema_test.yaml` and use `10.42.1.10/32` as the single pod example.
  No case accepts a prefix length 0.
- The Umami rule renders only while `config.umami.url` is set, on the port that URL names
  (`gitcd-site.umamiPort`). An empty `umami.to` does not fail the render.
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
  the image of `site:image:build`, runs `helm install --wait` with the default values and probes
  the pod through `kubectl port-forward` with the checks of `scripts/smoke-test-image.sh`. It
  deletes the cluster on every exit. `kind` and `kubectl` are pinned in `mise.toml`. The chart
  has no `helm test`.
- `helm-unittest` is pinned in `mise.toml` through the generic `github:` backend, since it
  is not in the mise registry and `helm plugin install <url>` is forbidden by the baseline.
  `task check:chart-unittest` links it into `.task/helm-plugins` and sets `HELM_PLUGINS`.
- A change to `values.yaml` changes `values.schema.json` and the values table in the chart
  `README.md` with it.
