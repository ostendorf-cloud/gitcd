# gitcd-site

Installs the [gitcd](https://github.com/ostendorf-cloud/gitcd) site on a Kubernetes cluster:
the landing page, the documentation and the legal pages, prerendered and served by one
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

The chart names no host, no address range and no operator of its own. Every install states the
operator of the imprint, and an install that routes traffic states a host and a range too:

```sh
helm install gitcd-site oci://ghcr.io/ostendorf-cloud/charts/gitcd-site --version <version> \
  --set-string operator.name=<name> \
  --set-string operator.street=<street and number> \
  --set-string operator.postalCode=<postal code> \
  --set-string operator.city=<city> \
  --set-string operator.email=<email> \
  --set ingress.enabled=true \
  --set 'ingress.hosts[0].host=<host>' \
  --set config.trustedProxyCidrs=<cidr of the ingress controller pods> \
  --set 'networkPolicy.ingressController.from[0].namespaceSelector.matchLabels.kubernetes\.io/metadata\.name=<namespace>'
```

Without the five operator values the install fails with a message that names the missing one.
Without the host, the range or the controller namespace a route fails the same way. An install
with the operator and no route renders a Deployment, a Service, a ServiceAccount and a
NetworkPolicy, reachable only from inside the cluster. Use `--set-string` for the postal code:
`--set` turns `12345` into a number, which the schema refuses.

The chart is published as an OCI artifact at `oci://ghcr.io/ostendorf-cloud/charts/gitcd-site`,
versioned in lock-step with every gitcd release. The image is
`ghcr.io/ostendorf-cloud/gitcd-site` and defaults to the chart's `appVersion` as tag.

## What the values carry

| Operator fact | Where it comes from |
| --- | --- |
| Operator named in the imprint and the privacy statement | `operator.*`, five fields required, the rest optional |
| Trusted proxy range | `config.trustedProxyCidrs`, required with a route |
| Umami URL and website id | `config.umami.url` and `config.umami.websiteId`, both or neither |
| Public host | `ingress.hosts` or `httpRoute.hostnames`, required with a route |
| Public origin | `config.siteUrl`, optional |

The imprint and privacy texts are page content in the image. The operator they name is not: the
chart renders `operator.*` as the `OPERATOR_*` variables, and the server writes them into
the imprint and privacy pages at start, through the `operator` package of govue. The five
required fields have no default, so the render fails while one is empty, and the site refuses to
start without them. The values are public page content, not secrets, and sit in the manifest.
The server writes the operator into the text of those pages, so a visitor without JavaScript
reads it too, see `site/AGENTS.md`.

The optional fields are `country`, `phone`, `representative`, `register`, `vatId`,
`contentResponsible` and `dataProtection`. An empty one renders no variable and no line.

Upgrade note: the operator moved from `config.operator` to the top level key `operator`, as in
every other site chart of the organisation. Rename the key in your values file. A values file
that still sets `config.operator` fails the render with a message that names the rename.

## Health, readiness and metrics

`/healthz`, `/readyz` and `/metrics` are served on a second, administrative listener
(`service.adminPort`, default `8081`), never on the public `service.port`. The probes point at
the `admin` container port. The `Ingress` and the `HTTPRoute` only ever route to the public
port. A scraper outside this chart reaches the admin port directly, in the cluster, and must
match `networkPolicy.scraper.from` to be admitted.

### ServiceMonitor

`metrics.serviceMonitor.enabled` renders a `ServiceMonitor` for the Prometheus Operator. It is
off by default, and the `ServiceMonitor` CRD must exist while it is on. The endpoint is fixed:
the `Service` port named `admin`, path `/metrics`.

- `metrics.serviceMonitor.interval` is a Prometheus duration such as `30s`. Empty leaves the
  field out, so the scrape interval of the Prometheus applies.
- `metrics.serviceMonitor.labels` are extra labels on the `ServiceMonitor`, for example the
  label the Prometheus selects monitors by. A key that the chart's labels also set takes the
  value given here.
- The Prometheus must also pass the `NetworkPolicy`: see `networkPolicy.scraper.from` below.

## External routing

`ingress.enabled` and `httpRoute.enabled` both default to `false`. They are mutually exclusive:
turning both on fails the render, naming which one to turn off. Both route every path to the
public port.

### Ingress

Set `ingress.enabled`, `ingress.hosts` and `config.trustedProxyCidrs`. `ingress.tls` carries
the certificate configuration directly on the object.

### Gateway API HTTPRoute

Set `httpRoute.enabled`, `httpRoute.hostnames`, `httpRoute.parentRefs.name`,
`httpRoute.parentRefs.namespace` and `config.trustedProxyCidrs`. The namespace has no default:
a `Gateway` usually lives outside the release's namespace. The `Gateway`'s own `allowedRoutes`
decides whether the reference is honoured.

### Trusted proxies

`config.trustedProxyCidrs` becomes `TRUSTED_PROXIES`, the proxies whose `X-Forwarded-For` the
site believes. Behind an `Ingress` or a `Gateway` it lists the pods of the controller or the
Gateway, as a comma separated list of addresses or CIDRs, for example `10.42.1.10/32` or a
small range that only those pods use. It does not name the whole pod range or the whole
Service range of the cluster: a client IP header from any other pod would then be believed.
`values.schema.json` refuses a range with the prefix length 0, such as `0.0.0.0/0` or `::/0`,
because it names every address. Where the controller pods get new addresses on a restart, use
the narrowest range that covers them.

Left empty, every request comes from the proxy's own address. A value with no entry, only
commas and whitespace, counts as empty. Every visitor then shares one bucket in each limiter,
the page rate limit here, and page view counting sees only the proxy. The chart refuses to
render a route without it.

While a route is on, `networkPolicy.enabled` must stay true and
`networkPolicy.ingressController.from` must name the controller or Gateway, so the public port
admits that source only. The chart refuses to render the combination without a source.

## NetworkPolicy

The policy is rendered by the `ostendorf-netpol` library chart, a dependency of this chart,
and follows the shared values contract of the organisation's charts. `networkPolicy.enabled`
defaults to `true`. The site holds no secret and reaches almost nothing, so a deny by default
costs nothing, and a default that leaves a public pod open is the wrong way round.

- The policy always governs ingress and egress.
- `networkPolicy.dns.to` is a raw peer list, CoreDNS in `kube-system` by default. It renders the
  DNS rule, port 53 over UDP and TCP, and an empty list fails the render.
- `networkPolicy.umami.to` is a raw peer list: a `podSelector`, a `namespaceSelector`, both, or
  an `ipBlock`. It renders only while `config.umami.url` is set, on the port that URL names:
  443 for https, 80 for http, or the port in the URL. An empty list opens that port only, to
  any destination.
- `networkPolicy.extraEgress` and `networkPolicy.extraIngress` are raw rule lists, appended as
  they are.
- Ingress to the public port needs `networkPolicy.ingressController.from`, a peer list naming
  the namespace and optionally the pods of the controller or `Gateway`. The chart fails to
  render a route without it, since the policy would drop every request.
- Ingress to the admin port is admitted to `networkPolicy.scraper.from`, rendered by the
  `scraperRule` helper of the library. The default is every pod of the namespace `monitoring`.
  That namespace and the admin port are unverified defaults: check them against the collector
  of the cluster and override the list where they differ. An empty list fails the render,
  because the rule would admit the admin port from every source. The node's own kubelet probes
  reach the port whatever the list says.
- The two ingress sources differ from a target's `to`: an empty `ingressController.from`
  renders no rule, so the public port stays closed. `scraper.from` never renders empty.
- A list in a values override replaces the default list. Set `networkPolicy.dns.to` to the
  peers you want, and the CoreDNS default is gone.
- Moving from a release before the library: `networkPolicy.ingressController`,
  `networkPolicy.metrics`, `networkPolicy.dns` and `networkPolicy.umami` took label maps and a
  `cidr` and a `port`, and now take peer lists. The old keys fail the schema. The DNS rule is
  always rendered now, where it rendered only with `config.umami.url` before, and an empty
  `networkPolicy.umami.to` no longer fails the render.
- Moving from a release with `networkPolicy.metrics.from`: the key is now
  `networkPolicy.scraper.from`, and `networkPolicy.metrics` fails the schema. The old default
  was an empty list that rendered no admin rule. The new default admits the namespace
  `monitoring` to the admin port, and an empty `networkPolicy.scraper.from` fails the render.
  Move the peers of the old key to the new one. The chart has no switch to drop the rule.
- The top level `metrics` key is new and holds the `ServiceMonitor` values only. It is not
  related to the old `networkPolicy.metrics`.

Set `networkPolicy.enabled=false` only when the cluster enforces its own default deny.

## Values

See `values.yaml` for the full, commented list. The ones most deployments touch:

| Key | Description | Default |
| --- | --- | --- |
| `image.repository` | Image | `ghcr.io/ostendorf-cloud/gitcd-site` |
| `image.tag` | Image tag | `.Chart.AppVersion` |
| `replicaCount` | Pod replicas. The page rate limit is per pod, so several replicas weaken it. | `1` |
| `service.port` | Public `Service` and container port | `8080` |
| `service.adminPort` | Admin listener: health, readiness and metrics, in-cluster only | `8081` |
| `resources` | Pod resource requests and limits | see `values.yaml` |
| `ingress.enabled`, `ingress.hosts` | Ingress and its hosts, no default host | `false`, `[]` |
| `httpRoute.enabled`, `httpRoute.hostnames` | HTTPRoute and its hostnames, no default host | `false`, `[]` |
| `httpRoute.parentRefs` | `Gateway` to attach to, name and namespace required | `""` |
| `operator.name`, `street`, `postalCode`, `city`, `email` | `OPERATOR_*`, the operator of the imprint and the privacy statement. Required, the render fails while one is empty | `""` |
| `operator.country`, `phone`, `representative`, `register`, `vatId`, `contentResponsible`, `dataProtection` | The optional `OPERATOR_*` fields, left out of the pages while empty | `""` |
| `config.trustedProxyCidrs` | `TRUSTED_PROXIES`: addresses or CIDRs of the controller or Gateway pods, not the whole pod range. Required with a route, and a value of only commas and whitespace counts as empty. A range with the prefix length 0 is refused | `""` |
| `config.siteUrl` | `SITE_URL`, the public origin | `""` (application default) |
| `config.umami.url`, `config.umami.websiteId` | Server side page view counting, both or neither | `""` |
| `networkPolicy.enabled` | Create the `NetworkPolicy`, see above | `true` |
| `networkPolicy.dns.to` | Peer list DNS runs on, must not be empty | CoreDNS in `kube-system` |
| `networkPolicy.umami.to` | Peer list for the Umami egress rule, empty opens its port only | `[]` |
| `networkPolicy.ingressController.from` | Peer list that may reach the public port, required with a route | `[]` |
| `networkPolicy.scraper.from` | Peer list that may reach the admin port, must not be empty | every pod of the namespace `monitoring` |
| `metrics.serviceMonitor.enabled` | Render a `ServiceMonitor` for the port `admin`, path `/metrics`. Needs the Prometheus Operator CRD | `false` |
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
