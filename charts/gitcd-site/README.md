# gitcd-site

Installs the [gitcd](https://github.com/ostendorf-cloud/gitcd) site on a Kubernetes cluster:
the landing page, prerendered and served by the `static-server` base image as one
stateless workload. The chart ships a `Deployment`, a `Service`, a `ServiceAccount`, a default
deny `NetworkPolicy` and, on request, an `Ingress` or an `HTTPRoute` or a `ServiceMonitor`.

## Prerequisites

- Kubernetes 1.27 or newer.
- Only if `httpRoute.enabled` is set: the Gateway API CRDs and a running `Gateway` with a
  listener that allows this release's namespace. This chart ships neither.
- A CNI that enforces `NetworkPolicy`. On any other cluster the policy renders and does
  nothing, with no error or warning.

## Installing

The chart depends on the `ostendorf-netpol` library chart from
`oci://ghcr.io/ostendorf-cloud/charts`. Installing the published chart needs nothing more. A
checkout needs `helm dependency build charts/gitcd-site` first, which reads that registry.

The chart names no host and no address of its own. An install that routes traffic states the
public address, a host and the controller namespace:

```sh
helm install gitcd-site oci://ghcr.io/ostendorf-cloud/charts/gitcd-site --version <version> \
  --set publicUrl=https://<host> \
  --set imprintUrl=<address of the imprint> \
  --set privacyUrl=<address of the privacy policy> \
  --set ingress.enabled=true \
  --set 'ingress.hosts[0].host=<host>' \
  --set 'networkPolicy.ingressController.from[0].namespaceSelector.matchLabels.kubernetes\.io/metadata\.name=<namespace>'
```

Without the host or the controller namespace a route fails the render with a message that names
the missing value. An install with no route renders a Deployment, a Service, a ServiceAccount
and a NetworkPolicy, reachable only from inside the cluster.

The chart is published as an OCI artifact at `oci://ghcr.io/ostendorf-cloud/charts/gitcd-site`,
versioned in lock-step with every gitcd release. The image is
`ghcr.io/ostendorf-cloud/gitcd-site` and defaults to the chart's `appVersion` as tag.

## What the values carry

The page is built once. `static-server` writes the public address and the links into it when the
container starts, from the environment the chart renders. None of them is a secret.

| Value | Variable | Effect |
| --- | --- | --- |
| `publicUrl` | `STATIC_SERVER_PUBLIC_URL` | Canonical links, alternate links, the sitemap and `robots.txt`. Empty keeps the default of the image. |
| `repositoryUrl` | `STATIC_SERVER_VAR_REPOSITORY_URL` | The links to the source. Empty removes them. |
| `docsUrl` | `STATIC_SERVER_VAR_DOCS_URL` | The links to the documentation. Empty removes them. |
| `imprintUrl` | `STATIC_SERVER_VAR_IMPRINT_URL` | The imprint link of the footer. Empty removes it. |
| `privacyUrl` | `STATIC_SERVER_VAR_PRIVACY_URL` | The privacy link of the footer. Empty removes it. |
| `behindTlsProxy` | `STATIC_SERVER_BEHIND_TLS_PROXY` | A proxy ends TLS in front of the server, so it sends `Strict-Transport-Security`. |

An empty value is passed as an empty variable, not left out: the image has the public repository
as its default, and only an empty variable removes that link. `imprintUrl` and `privacyUrl` have
no default, so no address means no link.

Upgrade note: this release removes `operator.*`, `config.umami.*`, `config.trustedProxyCidrs`
and `config.siteUrl`. The values schema refuses them, so remove them from your values file. The
site no longer holds the imprint and the privacy text: set `imprintUrl` and `privacyUrl` to the
central legal pages, and `publicUrl` to the address of the site. The `service.adminPort` is now
`service.metricsPort`, and the public `service.port` is `3000`.

## Health and metrics

`/healthz` is served on the public port, and the liveness and readiness probes use it.
`static-server` serves `/metrics` on its own port (`service.metricsPort`, default `9091`), which
the chart sets through `STATIC_SERVER_METRICS_LISTEN_ADDR`. The `Ingress` and the `HTTPRoute`
only ever route to the public port. A scraper reaches the metrics port directly, in the cluster,
and must match `networkPolicy.scraper.from` to be admitted.

The container runs as user 65532 with a read-only root file system, no capabilities and the
`RuntimeDefault` seccomp profile, which `static-server` needs no more than.

### ServiceMonitor

`metrics.serviceMonitor.enabled` renders a `ServiceMonitor` for the Prometheus Operator. It is
off by default, and the `ServiceMonitor` CRD must exist while it is on. The endpoint is fixed:
the `Service` port named `metrics`, path `/metrics`.

- `metrics.serviceMonitor.interval` is a Prometheus duration such as `30s`. Empty leaves the
  field out, so the scrape interval of the Prometheus applies.
- `metrics.serviceMonitor.labels` are extra labels on the `ServiceMonitor`, for example the
  label the Prometheus selects monitors by. A key that the chart's labels also set takes the
  value given here.
- The Prometheus must also pass the `NetworkPolicy`: see `networkPolicy.scraper.from` below.

## External routing

`ingress.enabled` and `httpRoute.enabled` both default to `false`. They are mutually exclusive:
turning both on fails the render, naming which one to turn off. Both route every path to the
public port. The host and the path are values, and the chart names none.

### Ingress

Set `ingress.enabled` and `ingress.hosts`. `ingress.tls` carries the certificate configuration
directly on the object.

### Gateway API HTTPRoute

Set `httpRoute.enabled`, `httpRoute.hostnames`, `httpRoute.parentRefs.name` and
`httpRoute.parentRefs.namespace`. The namespace has no default: a `Gateway` usually lives outside
the release's namespace. The `Gateway`'s own `allowedRoutes` decides whether the reference is
honored.

While a route is on, `networkPolicy.enabled` must stay true and
`networkPolicy.ingressController.from` must name the controller or Gateway, so the public port
admits that source only. The chart refuses to render the combination without a source.

## NetworkPolicy

The policy is rendered by the `ostendorf-netpol` library chart, a dependency of this chart,
and follows the shared values contract of the organization's charts. `networkPolicy.enabled`
defaults to `true`. The site holds no secret and reaches almost nothing, so a deny by default
costs nothing, and a default that leaves a public pod open is the wrong way round.

- The policy always governs ingress and egress.
- `networkPolicy.dns.to` is a raw peer list, CoreDNS in `kube-system` by default. It renders the
  DNS rule, port 53 over UDP and TCP, and an empty list fails the render.
- `networkPolicy.extraEgress` and `networkPolicy.extraIngress` are raw rule lists, appended as
  they are.
- Ingress to the public port needs `networkPolicy.ingressController.from`, a peer list naming
  the namespace and optionally the pods of the controller or `Gateway`. The chart fails to
  render a route without it, since the policy would drop every request.
- Ingress to the metrics port is admitted to `networkPolicy.scraper.from`, rendered by the
  `scraperRule` helper of the library. The default is every pod of the namespace `monitoring`.
  That namespace is an unverified default: check it against the collector
  of the cluster and override the list where they differ. An empty list fails the render,
  because the rule would admit the metrics port from every source. The node's own kubelet probes
  reach the port whatever the list says.
- The two ingress sources differ from a target's `to`: an empty `ingressController.from`
  renders no rule, so the public port stays closed. `scraper.from` never renders empty.
- A list in a values override replaces the default list. Set `networkPolicy.dns.to` to the
  peers you want, and the CoreDNS default is gone.
- The top level `metrics` key holds the `ServiceMonitor` values only.

Set `networkPolicy.enabled=false` only when the cluster enforces its own default deny.

## Values

See `values.yaml` for the full, commented list. The ones most deployments touch:

| Key | Description | Default |
| --- | --- | --- |
| `image.repository` | Image | `ghcr.io/ostendorf-cloud/gitcd-site` |
| `image.tag` | Image tag | `.Chart.AppVersion` |
| `replicaCount` | Pod replicas | `1` |
| `publicUrl` | `STATIC_SERVER_PUBLIC_URL`, the public address with its path | `""` (default of the image) |
| `repositoryUrl` | Address of the source repository, empty removes its links | `https://github.com/ostendorf-cloud/gitcd` |
| `docsUrl` | Address of the documentation, empty removes its links | `https://docs.gitcd.ostendorf.cloud` |
| `imprintUrl`, `privacyUrl` | The legal pages, hosted by you, empty removes the link | `""` |
| `behindTlsProxy` | A proxy ends TLS in front of the server | `false` |
| `service.port` | Public `Service` and container port, also the health endpoint | `3000` |
| `service.metricsPort` | Prometheus endpoint, in-cluster only | `9091` |
| `resources` | Pod resource requests and limits | see `values.yaml` |
| `ingress.enabled`, `ingress.hosts` | Ingress and its hosts, no default host | `false`, `[]` |
| `httpRoute.enabled`, `httpRoute.hostnames` | HTTPRoute and its hostnames, no default host | `false`, `[]` |
| `httpRoute.parentRefs` | `Gateway` to attach to, name and namespace required | `""` |
| `networkPolicy.enabled` | Create the `NetworkPolicy`, see above | `true` |
| `networkPolicy.dns.to` | Peer list DNS runs on, must not be empty | CoreDNS in `kube-system` |
| `networkPolicy.ingressController.from` | Peer list that may reach the public port, required with a route | `[]` |
| `networkPolicy.scraper.from` | Peer list that may reach the metrics port, must not be empty | every pod of the namespace `monitoring` |
| `metrics.serviceMonitor.enabled` | Render a `ServiceMonitor` for the port `metrics`, path `/metrics`. Needs the Prometheus Operator CRD | `false` |
| `metrics.serviceMonitor.interval` | Scrape interval as a Prometheus duration, empty uses the Prometheus default | `""` |
| `metrics.serviceMonitor.labels` | Extra labels on the `ServiceMonitor` | `{}` |
| `networkPolicy.extraIngress`, `networkPolicy.extraEgress` | Raw rules, appended as they are | `[]` |

## Uninstalling

```sh
helm uninstall gitcd-site
```

Removes everything this chart created. Nothing stays behind.

## Verification

- `helm lint` over the default values and the documented combinations.
- `kubeconform` over the rendered output of the same combinations. The default schema set
  carries no Gateway API schemas, so a second `-schema-location` points at the community
  [CRDs-catalog](https://github.com/datreeio/CRDs-catalog).
- [`helm-unittest`](https://github.com/helm-unittest/helm-unittest), run with
  `helm unittest charts/gitcd-site`. Every render-time guard has a `failedTemplate` case.

`task check:chart-lint`, `task check:chart-kubeconform` and `task check:chart-unittest` run them,
each in its own CI job, and build the chart dependencies first. A live install into a cluster is
not part of this static verification.
