# charts

The `gitcd` chart installs the landing page and the documentation. It deploys no CLI.
Each component has its own image, Service, Deployment and optional routes and metrics.
The image tags default to `appVersion`. The release updates both versions in Chart.yaml.
The publish workflow waits for both images before publishing the chart.

The docs require the root of a host. The landing page can use a path prefix.
The deployment supplies the legal links for both sites and operator data for the landing page.
Keep the reserved environment variables, values schema, tests and manifest in step.

Run `helm-docs --chart-search-root charts` when values change. Run `task check:chart-docs`,
`task check:chart-unittest`, `task check:chart-lint` and `task check:chart-kubeconform`.
The last two check defaults and each file in `ci/`. The schema check needs the network.
`task check:chart-install` loads both images into kind, runs Helm tests and probes both sites.
