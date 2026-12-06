#!/usr/bin/env bash
# Copyright 2026 Simon Ostendorf
# SPDX-License-Identifier: Apache-2.0
#
# Usage: smoke-test-image.sh <image-ref>
#
# Starts the site image given as $1 and asserts it serves the site the way
# the Helm chart runs it: health, readiness and metrics on the admin listener,
# and on the public one the prerendered home page in each language, a
# documentation page, both legal pages with the operator written into them,
# robots.txt and the sitemap. It also proves the image refuses to start without
# an operator, within a bounded time and with no tool beyond bash and docker,
# so it runs the same on Linux and macOS. Run by the docker-build job in
# .github/workflows/checks.yaml right after it builds and loads the image, so
# this never needs a registry.
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "usage: $0 <image-ref>" >&2
  exit 1
fi

image="$1"
container="gitcd-site-smoke-$$"
base_url="http://127.0.0.1:8080"
admin_url="http://127.0.0.1:8081"
ready_timeout=30
fail=0

cleanup() {
  local status=$?
  if [[ $status -ne 0 ]]; then
    echo "---- ${container} logs ----" >&2
    docker logs "$container" 2>&1 || true
    echo "---- end ${container} logs ----" >&2
  fi
  docker rm --force "$container" >/dev/null 2>&1 || true
  exit "$status"
}
trap cleanup EXIT

# The operator of the legal pages: invented values on a reserved example
# domain, the five the server requires. The chart passes the same variables.
operator_email="contact@example.com"

# An image without an operator must not start, and must name the variable it
# misses, never a value. The container exits at once, so a short limit is
# enough: a regression that lets it start fails here and does not hang until
# the job limit. The probe runs detached and polls the container state for up
# to ready_timeout seconds, so it needs no timeout binary, which macOS lacks.
# The container is removed by hand afterwards, since it is named.
docker run --detach --name "$container" --env "ALLOW_PLAIN_HTTP=true" "$image" >/dev/null
refused_running=true
for ((elapsed = 0; elapsed <= ready_timeout; elapsed++)); do
  refused_running="$(docker inspect --format '{{.State.Running}}' "$container")"
  if [[ $refused_running != "true" ]]; then
    break
  fi
  if ((elapsed < ready_timeout)); then
    sleep 1
  fi
done
refused_status="$(docker inspect --format '{{.State.ExitCode}}' "$container")"
refused="$(docker logs "$container" 2>&1)"
docker rm --force "$container" >/dev/null 2>&1 || true
if [[ $refused_running == "true" ]]; then
  echo "the image was still running ${ready_timeout}s after it started without an operator" >&2
  fail=1
elif [[ $refused_status -eq 0 ]]; then
  echo "the image started without an operator" >&2
  fail=1
elif [[ $refused != *"OPERATOR_NAME"* ]]; then
  echo "the refusal without an operator does not name OPERATOR_NAME: ${refused}" >&2
  fail=1
fi

# ALLOW_PLAIN_HTTP is for this script alone: it talks to the container over
# plain HTTP with nothing terminating TLS in front of it. The chart never sets
# it. No Umami variable is set, so the image also proves it runs without
# page view counting.
docker run \
  --detach \
  --name "$container" \
  --publish "127.0.0.1:8080:8080" \
  --publish "127.0.0.1:8081:8081" \
  --env "ALLOW_PLAIN_HTTP=true" \
  --env "OPERATOR_NAME=Example Operator" \
  --env "OPERATOR_STREET=Example Street 1" \
  --env "OPERATOR_POSTAL_CODE=12345" \
  --env "OPERATOR_CITY=Example City" \
  --env "OPERATOR_EMAIL=${operator_email}" \
  "$image" >/dev/null

# wait_for_health polls /healthz on the admin listener for up to
# ready_timeout seconds, failing immediately once the container itself has
# exited rather than waiting out the full timeout for a process that is
# already gone.
wait_for_health() {
  local elapsed=0 state exit_code
  while ((elapsed < ready_timeout)); do
    state="$(docker inspect --format '{{.State.Running}}' "$container" 2>/dev/null || echo false)"
    if [[ $state != "true" ]]; then
      exit_code="$(docker inspect --format '{{.State.ExitCode}}' "$container" 2>/dev/null || echo unknown)"
      echo "${container} exited early with code ${exit_code}" >&2
      return 1
    fi
    if curl --fail --silent --show-error --max-time 2 "${admin_url}/healthz" >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
    elapsed=$((elapsed + 1))
  done
  echo "timed out after ${ready_timeout}s waiting for /healthz" >&2
  return 1
}

if ! wait_for_health; then
  exit 1
fi

# assert_status and assert_contains each record a failure and keep going,
# checking every route rather than stopping at the first failure. Both default
# to base_url, the public listener. A third argument points at another one.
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

# assert_not_contains is the counterpart of assert_contains.
assert_not_contains() {
  local path="$1" needle="$2" url="${3:-$base_url}" body
  body="$(curl --silent "${url}${path}")" || body=""
  if [[ $body == *"$needle"* ]]; then
    echo "GET ${url}${path}: holds \"${needle}\"" >&2
    fail=1
  fi
}

# The public listener answers none of the admin routes.
assert_status "/metrics" "404"

# <h1 is structural markup of a page, not copy: it exists only in the
# prerendered page, never in the empty SPA shell dist/index.html. Asserting on
# it proves the prerendered HTML survived into this image.
assert_status "/en/" "200"
assert_contains "/en/" "<h1"
assert_status "/de/" "200"
assert_contains "/de/" "<h1"
# A documentation page is rendered from docs/ at build time, so a 200 with a
# heading proves the docs generator ran and its output reached the bundle.
assert_status "/en/docs/install" "200"
assert_contains "/en/docs/install" "<h1"
assert_status "/de/docs/commands" "200"
assert_status "/de/imprint" "200"
assert_status "/en/privacy" "200"
# The server writes the operator into the imprint and the privacy page of every
# language at start, and into no other page. The placeholder never reaches a
# visitor.
for page in /de/imprint /en/imprint /de/privacy /en/privacy; do
  assert_contains "$page" "$operator_email"
  assert_not_contains "$page" "__GITCD_OPERATOR__"
done
assert_not_contains "/en/" "$operator_email"
assert_not_contains "/en/docs/install" "$operator_email"
assert_status "/robots.txt" "200"
assert_status "/sitemap.xml" "200"
assert_status "/en/nope" "404"

if [[ $fail -ne 0 ]]; then
  echo "smoke test failed" >&2
  exit 1
fi

echo "smoke test passed"
