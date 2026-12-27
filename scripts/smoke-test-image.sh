#!/usr/bin/env bash
# Copyright 2026 Simon Ostendorf
# SPDX-License-Identifier: Apache-2.0
#
# Usage: smoke-test-image.sh <image-ref>
#
# Starts the site image given as $1 the way the Helm chart runs it, as user 65532 with a
# read-only root file system and without capabilities, and asserts that it serves the site:
# health on the public port and metrics on the metrics port, the root page that leads to a
# language, both language pages with the public address written into them, robots.txt and the
# sitemap. It also proves that an empty STATIC_SERVER_VAR_IMPRINT_URL removes the imprint link
# and that a set one renders it. Run task install:web-browsers first for the legal pages.
# The docker-build job in .github/workflows/checks.yaml runs this right after it
# builds and loads the image, so this never needs a registry.
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "usage: $0 <image-ref>" >&2
  exit 1
fi

image="$1"
container="gitcd-landing-smoke-$$"
port=3000
metrics_port=9091
base_url="http://127.0.0.1:${port}"
metrics_url="http://127.0.0.1:${metrics_port}"
imprint_url="https://legal.example.org/imprint"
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

# start_container runs the image detached, read only, as 65532 and without capabilities. The
# arguments are further --env options. It waits until /healthz answers, failing at once when
# the container has exited rather than waiting out the timeout for a process that is gone.
start_container() {
  docker rm --force "$container" >/dev/null 2>&1 || true
  docker run \
    --detach \
    --name "$container" \
    --read-only \
    --user 65532:65532 \
    --cap-drop ALL \
    --security-opt no-new-privileges \
    --publish "127.0.0.1:${port}:${port}" \
    --publish "127.0.0.1:${metrics_port}:${metrics_port}" \
    --env "STATIC_SERVER_PUBLIC_URL=${base_url}" \
    --env "STATIC_SERVER_METRICS_LISTEN_ADDR=0.0.0.0:${metrics_port}" \
    "$@" \
    "$image" >/dev/null
  local elapsed=0 state exit_code
  while ((elapsed < ready_timeout)); do
    state="$(docker inspect --format '{{.State.Running}}' "$container" 2>/dev/null || echo false)"
    if [[ $state != "true" ]]; then
      exit_code="$(docker inspect --format '{{.State.ExitCode}}' "$container" 2>/dev/null || echo unknown)"
      echo "${container} exited early with code ${exit_code}" >&2
      return 1
    fi
    if curl --fail --silent --show-error --max-time 2 "${base_url}/healthz" >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
    elapsed=$((elapsed + 1))
  done
  echo "timed out after ${ready_timeout}s waiting for /healthz" >&2
  return 1
}

# Each assert records a failure and keeps going, checking everything rather than stopping at
# the first failure. The last argument of each is the base address, the public port by default.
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

assert_not_contains() {
  local path="$1" needle="$2" url="${3:-$base_url}" body
  body="$(curl --silent "${url}${path}")" || body=""
  if [[ $body == *"$needle"* ]]; then
    echo "GET ${url}${path}: holds \"${needle}\"" >&2
    fail=1
  fi
}

# First run: no legal address, so the footer has no imprint link.
start_container

# The image runs as 65532 and, with --read-only, writes nowhere: a start without an error
# proves both.
assert_status "/healthz" "200"
assert_status "/metrics" "200" "$metrics_url"
assert_status "/metrics" "404"

# The root page is a page of its own that leads to a language: a link for each, and the script
# that picks one from the stored choice and the browser.
assert_status "/" "200"
assert_contains "/" "href=\"/en-US\""
assert_contains "/" "href=\"/de-DE\""
for page in imprint privacy; do
  for code in en-US de-DE; do
    assert_contains "/$page/" "href=\"/$code/$page\""
    assert_contains "/$code/$page/" "<h1"
    assert_not_contains "/$code/$page/" "data-ss-operator"
    assert_not_contains "/$code/$page/" "__ss_"
  done
done

# <h1 is structural markup of a prerendered page, never in an empty application shell, so it
# proves the pages survived into the image. The public address is written into the files.
for code in en-US de-DE; do
  assert_status "/${code}/" "200"
  assert_contains "/${code}/" "<h1"
  assert_contains "/${code}/" "rel=\"canonical\" href=\"${base_url}/${code}\""
  assert_not_contains "/${code}/" "__ss_"
  assert_not_contains "/${code}/" "umami"
done
# The UI adds the missing-operator sentence after mount. Check it in the running image.
LANDING_IMAGE_URL="$base_url" pnpm --filter @gitcd/landing exec playwright test legal.spec.ts --project chromium --grep "without an operator"

assert_status "/og/og-en-US.png" "200"
assert_status "/og/og-de-DE.png" "200"
assert_status "/img/screenshot.png" "200"

assert_status "/robots.txt" "200"
assert_contains "/robots.txt" "Sitemap: ${base_url}/sitemap.xml"
assert_status "/sitemap.xml" "200"
assert_contains "/sitemap.xml" "<loc>${base_url}/en-US</loc>"
assert_contains "/sitemap.xml" "<loc>${base_url}/de-DE</loc>"
assert_status "/en-US/nope" "404"

# No legal address: no imprint link, and no address of another origin in the page.
assert_not_contains "/en-US/" "Imprint"
assert_not_contains "/en-US/" "legal.example.org"

# Second run: the same image with an imprint address and an empty repository address. The
# imprint link renders, and the empty repository address removes the default link.
start_container \
  --env "STATIC_SERVER_VAR_PRIVACY_SELF_HOSTING=on" \
  --env "STATIC_SERVER_VAR_PRIVACY_HETZNER_HOSTING=on" \
  --env "STATIC_SERVER_VAR_PRIVACY_CLOUDFLARE=on" \
  --env "STATIC_SERVER_VAR_PRIVACY_HETZNER_MAIL=on" \
  --env "STATIC_SERVER_VAR_PRIVACY_HETZNER_DATABASE_BACKUP_DAYS=37" \
  --env "STATIC_SERVER_VAR_PRIVACY_HETZNER_FILE_BACKUP_DAYS=23" \
  --env "STATIC_SERVER_VAR_PRIVACY_HETZNER_FILE_LOCK_DAYS=14" \
  --env "STATIC_SERVER_VAR_OPERATOR_NAME=Example Operator" \
  --env "STATIC_SERVER_VAR_OPERATOR_STREET=Example" \
  --env "STATIC_SERVER_VAR_OPERATOR_POSTAL_CODE=Example" \
  --env "STATIC_SERVER_VAR_OPERATOR_CITY=Example" \
  --env "STATIC_SERVER_VAR_OPERATOR_EMAIL=legal@example.com" \
  --env "STATIC_SERVER_VAR_OPERATOR_COUNTRY=Example" \
  --env "STATIC_SERVER_VAR_OPERATOR_PHONE=Example" \
  --env "STATIC_SERVER_VAR_OPERATOR_REPRESENTATIVE=Example" \
  --env "STATIC_SERVER_VAR_OPERATOR_REGISTER=Example" \
  --env "STATIC_SERVER_VAR_OPERATOR_VAT_ID=Example" \
  --env "STATIC_SERVER_VAR_OPERATOR_CONTENT_RESPONSIBLE=Example" \
  --env "STATIC_SERVER_VAR_OPERATOR_DATA_PROTECTION=Example" \
  --env "STATIC_SERVER_VAR_IMPRINT_URL=${imprint_url}" \
  --env "STATIC_SERVER_VAR_REPOSITORY_URL="
assert_contains "/en-US/" "href=\"${imprint_url}\""
assert_not_contains "/en-US/" "github.com/ostendorf-cloud/gitcd\""

for code in en-US de-DE; do
  for page in imprint privacy; do
    assert_contains "/$code/$page/" "Example Operator"
    assert_not_contains "/$code/$page/" "__ss_"
  done
done
LANDING_IMAGE_URL="$base_url" pnpm --filter @gitcd/landing exec playwright test legal.spec.ts --project chromium --grep "each retention period"
"$(dirname "$0")/image-memory.sh" "$container"

if [[ $fail -ne 0 ]]; then
  echo "smoke test failed" >&2
  exit 1
fi

echo "smoke test passed"
