# gitcd-site

Installs the [gitcd](https://github.com/ostendorf-cloud/gitcd) site on a Kubernetes cluster:
the landing page, the documentation and the legal pages, prerendered and served by one
stateless workload. The chart ships a `Deployment`, a `Service`, a `ServiceAccount`, a default
deny `NetworkPolicy` and, on request, an `Ingress` or an `HTTPRoute`.

## Prerequisites

- Kubernetes 1.27 or newer.
- Only if `httpRoute.enabled` is set: the Gateway API CRDs and a running `Gateway` with a
  listener that allows this release's namespace. This chart ships neither.
- A CNI that enforces `NetworkPolicy`. On any other cluster the policy renders and does
  nothing, with no error or warning.

## Installing

The chart names no host and no address range of its own. An install that routes traffic must
state both:

```sh
helm install gitcd-site oci://ghcr.io/ostendorf-cloud/charts/gitcd-site --version <version> \
  --set ingress.enabled=true \
  --set 'ingress.hosts[0].host=<host>' \
  --set config.trustedProxyCidrs=<cidr of the ingress controller pods> \
  --set 'networkPolicy.ingressController.namespaceSelector.kubernetes\.io/metadata\.name=<namespace>'
```

Without those four values the install fails with a message that names the missing one. A
plain `helm install gitcd-site charts/gitcd-site` renders a Deployment, a Service, a
ServiceAccount and a NetworkPolicy, reachable only from inside the cluster.

The chart is published as an OCI artifact at `oci://ghcr.io/ostendorf-cloud/charts/gitcd-site`,
versioned in lock-step with every gitcd release. The image is
`ghcr.io/ostendorf-cloud/gitcd-site` and defaults to the chart's `appVersion` as tag.

## What the values carry

| Operator fact | Where it comes from |
| --- | --- |
| Trusted proxy range | `config.trustedProxyCidrs`, required with a route |
| Umami URL and website id | `config.umami.url` and `config.umami.websiteId`, both or neither |
| Public host | `ingress.hosts` or `httpRoute.hostnames`, required with a route |
| Public origin | `config.siteUrl`, optional |

The imprint and privacy texts are page content in the image, not chart values. The operator
facts they name are edited in the site's source (`site/web/src/components/ImprintView.vue`
and `PrivacyView.vue`) and reach the cluster with the next image.

## Health, readiness and metrics

`/healthz`, `/readyz` and `/metrics` are served on a second, administrative listener
(`service.adminPort`, default `8081`), never on the public `service.port`. The probes point at
the `admin` container port. The `Ingress` and the `HTTPRoute` only ever route to the public
port. A scraper outside this chart reaches the admin port directly, in the cluster, and needs
`networkPolicy.metrics` to be admitted.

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
site believes. Behind an `Ingress` or a `Gateway` it must be the address range of the
controller's or the Gateway's pods. Left empty, every request comes from the proxy's own
address. The page rate limit then shares one bucket across all visitors and page view counting
sees only the proxy. The chart refuses to render a route without it.

## NetworkPolicy

`networkPolicy.enabled` defaults to `true`, a deviation from the sibling charts, whose policy
defaults to off. The site holds no secret and reaches almost nothing, so a deny by default
costs nothing, and a default that leaves a public pod open is the wrong way round.

- The policy always governs ingress and egress.
- Ingress to the public port needs `networkPolicy.ingressController`, the namespace and
  optionally the pods of the controller or `Gateway`. The chart fails to render a route
  without it, since the policy would drop every request.
- Ingress to the admin port needs `networkPolicy.metrics`. Without it only the node's own
  kubelet probes reach that port.
- Egress is empty, so it denies all egress, until `config.umami.url` is set. Then the pod may
  resolve names (`networkPolicy.dns`, kube-dns by default) and reach Umami at
  `networkPolicy.umami`, a `cidr` for an instance outside the cluster or a selector for one
  inside it. The chart fails to render without one of them.
- A values override of a default map replaces it key by key. Null both `dns` selectors for a
  rule on port 53 to any destination.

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
| `config.trustedProxyCidrs` | `TRUSTED_PROXIES`, required with a route | `""` |
| `config.siteUrl` | `SITE_URL`, the public origin | `""` (application default) |
| `config.umami.url`, `config.umami.websiteId` | Server side page view counting, both or neither | `""` |
| `networkPolicy.enabled` | Create the `NetworkPolicy`, see above | `true` |
| `networkPolicy.ingressController` | Who may reach the public port | `{}` |
| `networkPolicy.metrics` | Who may reach the admin port | `{}` |
| `networkPolicy.umami` | Egress destination for Umami, required with `config.umami.url` | `{}` and port `443` |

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

`task lint:helm`, `task validate:kubeconform` and `task test:helm` run them, each in its own CI
job. A live install into a cluster is not part of this static verification.
