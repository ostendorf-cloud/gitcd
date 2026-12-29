#!/usr/bin/env bash
# Copyright 2026 Simon Ostendorf
# SPDX-License-Identifier: Apache-2.0
#
# Install both local images in kind and request a page from each Service.
set -euo pipefail

if [[ $# -ne 2 || $1 != *:* || $2 != *:* ]]; then
  echo "usage: $0 <landing:tag> <docs:tag>" >&2
  exit 1
fi

image="$1"
repository="${image%:*}"
tag="${image##*:}"
cluster="gitcd-chart-$$"
namespace="gitcd"
release="gitcd"
chart="charts/gitcd"
install_timeout="180s"
ready_timeout=30
base_url="http://127.0.0.1:13000"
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

kind create cluster --name "$cluster" --wait 120s
kind load docker-image "$image" --name "$cluster"

kind load docker-image "$2" --name "$cluster"
helm install "$release" "$chart" \
  --namespace "$namespace" --create-namespace \
  --set "landing.imageRepository=${repository},landing.imageTag=${tag}" \
  --set "docs.imageRepository=${2%:*},docs.imageTag=${2##*:}" \
  --wait --timeout "$install_timeout"
helm test "$release" --namespace "$namespace" --logs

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
    if curl --fail --silent --show-error --max-time 2 "${base_url}/healthz" >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
    elapsed=$((elapsed + 1))
  done
  echo "timed out after ${ready_timeout}s waiting for /healthz through the port-forward" >&2
  return 1
}

# The root of the documentation is a static redirect without a heading, so its first page is checked.
for component in landing docs; do
  page="/"
  if [[ $component == docs ]]; then
    page="/getting-started/what-is-gitcd/"
  fi
  kubectl --namespace "$namespace" port-forward "service/$release-$component" 13000:3000 \
    >"$workdir/port-forward.log" 2>&1 &
  forward_pid=$!
  wait_for_health
  curl --fail --silent --show-error "$base_url$page" >"$workdir/page"
  grep -q '<h1' "$workdir/page"
  kill "$forward_pid"
  wait "$forward_pid" || true
  forward_pid=""
done
