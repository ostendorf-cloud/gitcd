#!/usr/bin/env bash
# Copyright 2026 Simon Ostendorf
# SPDX-License-Identifier: Apache-2.0
#
# Usage: test-chart-install.sh <image-ref>
#
# Installs charts/gitcd-site into a throwaway kind cluster with the site image
# given as $1 (repository:tag, a locally built image, never pulled), waits for
# the release with "helm install --wait", checks that the release is deployed
# and that the pod answers through the Service, with the same checks
# smoke-test-image.sh runs against a bare container. Run by the chart-install
# job in .github/workflows/checks.yaml. The cluster, the kubeconfig and the
# port-forward are removed on every exit, a failure included.
set -euo pipefail

if [[ $# -ne 1 || $1 != *:* ]]; then
  echo "usage: $0 <image-repository:tag>" >&2
  exit 1
fi

image="$1"
repository="${image%:*}"
tag="${image##*:}"
cluster="gitcd-chart-$$"
namespace="gitcd-site"
release="gitcd-site"
chart="charts/gitcd-site"
install_timeout="180s"
ready_timeout=30
base_url="http://127.0.0.1:18080"
admin_url="http://127.0.0.1:18081"
fail=0

workdir="$(mktemp -d "${TMPDIR:-/tmp}/gitcd-chart-install.XXXXXX")"
# A kubeconfig of its own keeps the run away from the caller's contexts.
export KUBECONFIG="${workdir}/kubeconfig"
forward_pid=""

cleanup() {
  local status=$?
  if [[ -n $forward_pid ]]; then
    kill "$forward_pid" >/dev/null 2>&1 || true
    wait "$forward_pid" >/dev/null 2>&1 || true
  fi
  if [[ $status -ne 0 && -s $KUBECONFIG ]]; then
    echo "---- ${namespace} state ----" >&2
    kubectl --namespace "$namespace" get all >&2 || true
    kubectl --namespace "$namespace" describe pods >&2 || true
    kubectl --namespace "$namespace" logs --selector "app.kubernetes.io/instance=${release}" --tail 100 >&2 || true
    echo "---- end ${namespace} state ----" >&2
  fi
  kind delete cluster --name "$cluster" >/dev/null 2>&1 || true
  rm -rf "$workdir"
  exit "$status"
}
trap cleanup EXIT

# The chart depends on the ostendorf-netpol library chart in an OCI registry.
helm dependency build "$chart"

kind create cluster --name "$cluster" --wait 120s
kind load docker-image "$image" --name "$cluster"

# The default values plus the operator, no route and no Umami: the documented
# plain install, with the NetworkPolicy on. The operator has no default and the
# render fails without it: invented values on a reserved example domain, as
# strings so the postal code stays one. The image comes from the local load, so
# only its repository and tag are set besides.
operator_email="contact@example.org"
helm install "$release" "$chart" \
  --namespace "$namespace" \
  --create-namespace \
  --set "image.repository=${repository}" \
  --set "image.tag=${tag}" \
  --set-string "config.operator.name=Example Operator" \
  --set-string "config.operator.street=Example Street 1" \
  --set-string "config.operator.postalCode=12345" \
  --set-string "config.operator.city=Example City" \
  --set-string "config.operator.email=${operator_email}" \
  --wait \
  --timeout "$install_timeout"

deployed="$(helm list --namespace "$namespace" --deployed --filter "^${release}\$" --short)"
if [[ $deployed != "$release" ]]; then
  echo "release ${release} is not in status deployed" >&2
  helm list --namespace "$namespace" --all >&2 || true
  exit 1
fi

# The Service carries both ports, so one forward reaches the public and the
# admin listener. The forward starts after the install, whose --wait has
# already seen the pod ready.
kubectl --namespace "$namespace" port-forward "service/${release}" 18080:8080 18081:8081 \
  >"${workdir}/port-forward.log" 2>&1 &
forward_pid=$!

# wait_for_health polls /healthz through the forward for up to ready_timeout
# seconds, failing at once when the forward itself has exited.
wait_for_health() {
  local elapsed=0
  while ((elapsed < ready_timeout)); do
    if ! kill -0 "$forward_pid" >/dev/null 2>&1; then
      echo "kubectl port-forward exited early:" >&2
      cat "${workdir}/port-forward.log" >&2
      return 1
    fi
    if curl --fail --silent --show-error --max-time 2 "${admin_url}/healthz" >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
    elapsed=$((elapsed + 1))
  done
  echo "timed out after ${ready_timeout}s waiting for /healthz through the port-forward" >&2
  return 1
}

if ! wait_for_health; then
  exit 1
fi

# Same helpers as smoke-test-image.sh: each records a failure and keeps going.
assert_status() {
  local path="$1" want="$2" url="${3:-$base_url}" got
  got="$(curl --silent --output /dev/null --write-out '%{http_code}' "${url}${path}")" || got=""
  if [[ $got != "$want" ]]; then
    echo "GET ${url}${path}: want status ${want}, got \"${got}\"" >&2
    fail=1
  fi
}

assert_contains() {
  local path="$1" needle="$2" url="${3:-$base_url}" body
  body="$(curl --silent "${url}${path}")" || body=""
  if [[ $body != *"$needle"* ]]; then
    echo "GET ${url}${path}: missing \"${needle}\"" >&2
    fail=1
  fi
}

assert_status "/healthz" "200" "$admin_url"
assert_status "/readyz" "200" "$admin_url"
assert_status "/metrics" "200" "$admin_url"
assert_status "/metrics" "404"

# assert_not_contains is the counterpart of assert_contains.
assert_not_contains() {
  local path="$1" needle="$2" url="${3:-$base_url}" body
  body="$(curl --silent "${url}${path}")" || body=""
  if [[ $body == *"$needle"* ]]; then
    echo "GET ${url}${path}: holds \"${needle}\"" >&2
    fail=1
  fi
}

# <h1 is structural markup of a prerendered page, never in the empty SPA shell,
# so it proves the pages survived into the image the chart runs.
assert_status "/en/" "200"
assert_contains "/en/" "<h1"
assert_status "/de/" "200"
assert_contains "/de/" "<h1"
assert_status "/en/docs/install" "200"
assert_status "/de/imprint" "200"
assert_status "/en/privacy" "200"
# The chart's OPERATOR_* variables reach the legal pages, and no other page.
for page in /de/imprint /en/imprint /de/privacy /en/privacy; do
  assert_contains "$page" "$operator_email"
  assert_not_contains "$page" "__GITCD_OPERATOR__"
done
assert_not_contains "/en/" "$operator_email"
assert_status "/robots.txt" "200"
assert_status "/sitemap.xml" "200"
assert_status "/en/nope" "404"

if [[ $fail -ne 0 ]]; then
  echo "chart install test failed" >&2
  exit 1
fi

echo "chart install test passed"
