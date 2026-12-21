#!/usr/bin/env bash
# Copyright 2026 Simon Ostendorf
# SPDX-License-Identifier: Apache-2.0
#
# Usage: verify-winget-release.sh <tag> <work dir>
#
# Downloads the winget manifest set of one published release and verifies it,
# so the jobs that test and submit it work on files that passed the same chain
# as a reader's download (docs/01.getting-started/1.install.md, "Verify a download"):
#
#   1. the release is published, not a draft. With REQUIRE_STABLE=true it must
#      not carry the pre-release flag either;
#   2. the checksums file verifies against its cosign bundle and the identity of
#      release.yaml on the main branch (decisions/0004-keyless-signing.md);
#   3. scripts/check-winget-manifest.sh accepts the three manifest files against
#      the tag and that verified checksums file.
#
# The manifest files are not signed themselves. Step 3 ties every installer
# sha256 to the signed checksums file, which is what stands in for a signature.
#
# Result, under <work dir>:
#   release/    the downloaded assets, untouched
#   manifest/   the three manifest files and nothing else
#   tested      only when WANT_DIGEST is set and equals the manifest's digest:
#               the proof that this is the manifest set an earlier job tested
#
# The digest is the sha256 of the version, installer and locale file in that
# order, concatenated. It is printed, and written to GITHUB_OUTPUT as "digest"
# together with "manifest-dir" and "prerelease" when that file exists.
#
# GH_TOKEN reads this repository's published release and nothing else. The
# script holds no other credential. GITHUB_REPOSITORY names the repository the
# signing identity is built from. A tag with other than one line is refused.
set -euo pipefail

if [ "$#" -ne 2 ]; then
  echo "usage: $0 <tag> <work dir>" >&2
  exit 2
fi

tag="$1"
work="$2"
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
require_stable="${REQUIRE_STABLE:-false}"
want_digest="${WANT_DIGEST:-}"
id="OstendorfCloud.gitcd"

: "${GITHUB_REPOSITORY:?GITHUB_REPOSITORY must name the repository the release belongs to}"

# The workflow hands over the release job's tags output. One run releases one
# tag here, so a value with several lines is refused instead of guessed at.
tag_re='^v[0-9]+\.[0-9]+\.[0-9]+([-+][0-9A-Za-z.+-]+)?$'
if ! [[ ${tag} =~ ${tag_re} ]]; then
  echo "'${tag}' is not exactly one release tag of the form vMAJOR.MINOR.PATCH" >&2
  exit 1
fi
if [ "${require_stable}" != "true" ] && [ "${require_stable}" != "false" ]; then
  echo "REQUIRE_STABLE must be true or false, not '${require_stable}'" >&2
  exit 1
fi

# Read the flags into a variable on their own statement, so a failure of gh
# stops the script instead of being taken for an answer.
if ! flags="$(gh release view "${tag}" --json isDraft,isPrerelease --jq '"\(.isDraft) \(.isPrerelease)"')"; then
  echo "cannot read the release for ${tag}: it is missing, still a draft or not visible to the token" >&2
  exit 1
fi
read -r draft prerelease <<<"${flags}"
if [ "${draft}" != "false" ]; then
  echo "${tag} is a draft, its assets are not public yet" >&2
  exit 1
fi
if [ "${prerelease}" != "true" ] && [ "${prerelease}" != "false" ]; then
  echo "unexpected isPrerelease value for ${tag}: ${prerelease}" >&2
  exit 1
fi
if [ "${require_stable}" = "true" ] && [ "${prerelease}" = "true" ]; then
  echo "${tag} is a pre-release, nothing is submitted for it" >&2
  exit 1
fi

if [ -e "${work}" ] && [ -n "$(ls -A "${work}")" ]; then
  echo "work directory ${work} is not empty" >&2
  exit 1
fi
mkdir -p "${work}/release" "${work}/manifest"

echo "downloading the assets of ${tag}"
if ! gh release download "${tag}" --dir "${work}/release" --clobber \
  --pattern "${id}.yaml" --pattern "${id}.installer.yaml" --pattern "${id}.locale.en-US.yaml" \
  --pattern "*_checksums.txt" --pattern "*_checksums.txt.sigstore.json"; then
  echo "cannot download the manifest set and the checksums of ${tag}" >&2
  exit 1
fi

# Exactly one checksums file and one bundle, so nothing is picked by chance.
checksums_files=("${work}"/release/*_checksums.txt)
bundle_files=("${work}"/release/*_checksums.txt.sigstore.json)
if [ "${#checksums_files[@]}" -ne 1 ] || [ ! -s "${checksums_files[0]}" ]; then
  echo "expected exactly one non-empty checksums file in the release ${tag}" >&2
  exit 1
fi
if [ "${#bundle_files[@]}" -ne 1 ] || [ ! -s "${bundle_files[0]}" ]; then
  echo "expected exactly one non-empty checksums signature bundle in the release ${tag}" >&2
  exit 1
fi
checksums="${checksums_files[0]}"
bundle="${bundle_files[0]}"

# The identity is built from the repository and the fixed workflow path and
# branch, never from this run's own workflow ref, as publish-release-assets.sh
# does. No variable turns the check off.
echo "verifying the signature of ${checksums##*/}"
if ! cosign verify-blob --bundle "${bundle}" \
  --certificate-identity "https://github.com/${GITHUB_REPOSITORY}/.github/workflows/release.yaml@refs/heads/main" \
  --certificate-oidc-issuer "https://token.actions.githubusercontent.com" \
  "${checksums}"; then
  echo "the signature of the checksums of ${tag} does not verify against the release workflow identity on the main branch" >&2
  exit 1
fi

manifest_names=("${id}.yaml" "${id}.installer.yaml" "${id}.locale.en-US.yaml")
for name in "${manifest_names[@]}"; do
  if [ ! -s "${work}/release/${name}" ]; then
    echo "the release ${tag} carries no non-empty ${name}" >&2
    exit 1
  fi
  cp "${work}/release/${name}" "${work}/manifest/${name}"
done

echo "checking the manifest of ${tag}"
if ! "${script_dir}/check-winget-manifest.sh" "${work}/manifest" "${tag}" "${checksums}"; then
  echo "the winget manifest of ${tag} failed its check" >&2
  exit 1
fi

sha256_of_stdin() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum | cut -d' ' -f1
  else
    shasum -a 256 | cut -d' ' -f1
  fi
}
digest="$(cat "${work}/manifest/${manifest_names[0]}" "${work}/manifest/${manifest_names[1]}" "${work}/manifest/${manifest_names[2]}" | sha256_of_stdin)"
echo "manifest digest ${digest}"

if [ -n "${want_digest}" ]; then
  if [ "${digest}" != "${want_digest}" ]; then
    echo "the manifest of ${tag} differs from the one that was tested: digest ${digest}, tested ${want_digest}" >&2
    exit 1
  fi
  printf '%s\n' "${digest}" >"${work}/tested"
fi

# A Windows runner's tools want a Windows path, a POSIX one is no use to them.
manifest_dir="${work}/manifest"
if command -v cygpath >/dev/null 2>&1; then
  manifest_dir="$(cygpath -m "${manifest_dir}")"
fi
if [ -n "${GITHUB_OUTPUT:-}" ]; then
  {
    echo "manifest-dir=${manifest_dir}"
    echo "digest=${digest}"
    echo "prerelease=${prerelease}"
  } >>"${GITHUB_OUTPUT}"
fi
