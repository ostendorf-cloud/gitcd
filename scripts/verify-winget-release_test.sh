#!/usr/bin/env bash
# Copyright 2026 Simon Ostendorf
# SPDX-License-Identifier: Apache-2.0
# Unit tests for verify-winget-release.sh. A fake gh, a fake cosign and a stub
# for check-winget-manifest.sh stand in for the real tools, so these run
# offline and never touch a real release. The script under test is copied next
# to the stub, as it finds its sibling script through its own directory.
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# An explicit template, because macOS mktemp ignores TMPDIR without one.
work="$(mktemp -d "${TMPDIR:-/tmp}/verify-winget-release-test.XXXXXXXX")"
finished=no
# An old bash can stop a script on an expansion it does not know and still
# exit 0, so a run that did not reach its last line fails here.
trap 'rm -rf "${work}"; if [ "${finished}" != yes ]; then if [ "${failures:-0}" -eq 0 ]; then echo "test script stopped before its last line" >&2; fi; exit 1; fi' EXIT

bin="${work}/bin"
scripts="${work}/scripts"
mkdir -p "${bin}" "${scripts}"
cp "${script_dir}/verify-winget-release.sh" "${scripts}/verify-winget-release.sh"
script="${scripts}/verify-winget-release.sh"

# The stub records its arguments and fails on request.
cat <<'STUB' >"${scripts}/check-winget-manifest.sh"
#!/usr/bin/env bash
echo "check $*" >>"${CALL_LOG}"
[ -z "${FAKE_CHECK_FAILS:-}" ] || { echo "stub check failed" >&2; exit 1; }
STUB
chmod +x "${scripts}/check-winget-manifest.sh"

# The fake gh is steered by environment variables:
#   FAKE_DRAFT, FAKE_PRERELEASE  the answers of "release view"
#   FAKE_VIEW_FAILS              "release view" fails
#   FAKE_DOWNLOAD_FAILS          "release download" fails
#   FAKE_OMIT                    a file name the download leaves out
#   FAKE_EXTRA_CHECKSUMS         a second checksums file is downloaded too
cat <<'FAKE_GH' >"${bin}/gh"
#!/usr/bin/env bash
echo "gh $*" >>"${CALL_LOG}"
case "$1 $2" in
"release view")
  [ -z "${FAKE_VIEW_FAILS:-}" ] || { echo "fake gh: not found" >&2; exit 1; }
  echo "${FAKE_DRAFT:-false} ${FAKE_PRERELEASE:-false}"
  exit 0
  ;;
"release download")
  [ -z "${FAKE_DOWNLOAD_FAILS:-}" ] || { echo "fake gh: download failed" >&2; exit 1; }
  dir=""
  for ((i = 1; i <= $#; i++)); do
    j=$((i + 1))
    [ "${!i}" != "--dir" ] || dir="${!j}"
  done
  mkdir -p "${dir}"
  for name in OstendorfCloud.gitcd.yaml OstendorfCloud.gitcd.installer.yaml OstendorfCloud.gitcd.locale.en-US.yaml \
    gitcd_1.2.3_checksums.txt gitcd_1.2.3_checksums.txt.sigstore.json; do
    [ "${name}" != "${FAKE_OMIT:-}" ] || continue
    printf 'content of %s\n' "${name}" >"${dir}/${name}"
  done
  [ -z "${FAKE_EXTRA_CHECKSUMS:-}" ] || echo "other" >"${dir}/gitcd_9.9.9_checksums.txt"
  exit 0
  ;;
esac
echo "fake gh: unexpected call: $*" >&2
exit 1
FAKE_GH
chmod +x "${bin}/gh"

cat <<'FAKE_COSIGN' >"${bin}/cosign"
#!/usr/bin/env bash
echo "cosign $*" >>"${CALL_LOG}"
[ -z "${FAKE_COSIGN_FAILS:-}" ] || { echo "fake cosign: no match" >&2; exit 1; }
FAKE_COSIGN
chmod +x "${bin}/cosign"

export PATH="${bin}:${PATH}"
export GITHUB_REPOSITORY="ostendorf-cloud/gitcd"
export GH_TOKEN="release-token"

failures=0

sha_of_stdin() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum | cut -d' ' -f1
  else
    shasum -a 256 | cut -d' ' -f1
  fi
}

# The digest of the three files the fake gh writes, in the script's order.
good_digest="$(printf 'content of %s\n' OstendorfCloud.gitcd.yaml OstendorfCloud.gitcd.installer.yaml OstendorfCloud.gitcd.locale.en-US.yaml | sha_of_stdin)"

reset_fakes() {
  unset FAKE_DRAFT FAKE_PRERELEASE FAKE_VIEW_FAILS FAKE_DOWNLOAD_FAILS FAKE_OMIT FAKE_EXTRA_CHECKSUMS \
    FAKE_COSIGN_FAILS FAKE_CHECK_FAILS REQUIRE_STABLE WANT_DIGEST
}

fail() {
  echo "FAIL $1"
  failures=$((failures + 1))
}

# run_case name tag want_status want_stderr_substring
# Leaves CASE_DIR, the work directory and the logs for the caller to inspect.
run_case() {
  local case_name="$1" tag="$2" want_status="$3" want_stderr="$4"

  CASE_DIR="${work}/case"
  CALL_LOG="${CASE_DIR}/calls.log"
  GITHUB_OUTPUT="${CASE_DIR}/output"
  export CASE_DIR CALL_LOG GITHUB_OUTPUT
  rm -rf "${CASE_DIR}"
  mkdir -p "${CASE_DIR}"
  : >"${CALL_LOG}"
  : >"${GITHUB_OUTPUT}"

  status=0
  "${script}" "${tag}" "${CASE_DIR}/winget" >"${CASE_DIR}/stdout" 2>"${CASE_DIR}/stderr" || status=$?

  if [ "${want_status}" = "0" ] && [ "${status}" -ne 0 ]; then
    fail "${case_name}: exit status = ${status}, want 0 (stderr: $(cat "${CASE_DIR}/stderr"))"
    return 1
  fi
  if [ "${want_status}" != "0" ] && [ "${status}" -eq 0 ]; then
    fail "${case_name}: exit status = 0, want non-zero"
    return 1
  fi
  if [ -n "${want_stderr}" ] && ! grep -qF -- "${want_stderr}" "${CASE_DIR}/stderr"; then
    fail "${case_name}: stderr = $(cat "${CASE_DIR}/stderr"), want it to contain: ${want_stderr}"
    return 1
  fi
  if grep -rqF "release-token" "${CASE_DIR}/stdout" "${CASE_DIR}/stderr"; then
    fail "${case_name}: the token reached the output"
    return 1
  fi
  echo "PASS ${case_name}"
}

# called <substring> and not_called <substring> look in the call log.
called() { grep -qF -- "$1" "${CALL_LOG}"; }
not_called() { ! grep -qF -- "$1" "${CALL_LOG}"; }

reset_fakes
if run_case "a published stable release passes the whole chain" v1.2.3 0 ""; then
  called "cosign verify-blob --bundle ${CASE_DIR}/winget/release/gitcd_1.2.3_checksums.txt.sigstore.json" || fail "cosign was not given the bundle"
  called "--certificate-identity https://github.com/ostendorf-cloud/gitcd/.github/workflows/release.yaml@refs/heads/main" ||
    fail "cosign was not given the identity of release.yaml on main"
  called "--certificate-oidc-issuer https://token.actions.githubusercontent.com" || fail "cosign was not given the issuer"
  called "check ${CASE_DIR}/winget/manifest v1.2.3 ${CASE_DIR}/winget/release/gitcd_1.2.3_checksums.txt" ||
    fail "the manifest check was not run on the verified files"
  [ "$(find "${CASE_DIR}/winget/manifest" -type f | wc -l | tr -d ' ')" = 3 ] || fail "the manifest directory does not hold three files"
  grep -qF "digest=${good_digest}" "${GITHUB_OUTPUT}" || fail "the digest output is missing or wrong"
  grep -qF "prerelease=false" "${GITHUB_OUTPUT}" || fail "the prerelease output is missing"
  grep -q "^manifest-dir=" "${GITHUB_OUTPUT}" || fail "the manifest-dir output is missing"
  [ ! -e "${CASE_DIR}/winget/tested" ] || fail "tested exists without a digest to compare"
fi

reset_fakes
export WANT_DIGEST="${good_digest}"
if run_case "the tested digest is recorded when the manifest equals it" v1.2.3 0 ""; then
  [ "$(cat "${CASE_DIR}/winget/tested")" = "${good_digest}" ] || fail "tested does not hold the digest"
fi

reset_fakes
export WANT_DIGEST="0000000000000000000000000000000000000000000000000000000000000000"
if run_case "a manifest that is not the tested one is refused" v1.2.3 1 "differs from the one that was tested"; then
  [ ! -e "${CASE_DIR}/winget/tested" ] || fail "tested was written for a different manifest"
fi

reset_fakes
FAKE_PRERELEASE=true
export FAKE_PRERELEASE
if run_case "a pre-release passes for a rehearsal and says so" v1.2.3-rc.1 0 ""; then
  grep -qF "prerelease=true" "${GITHUB_OUTPUT}" || fail "the prerelease output is not true"
fi

reset_fakes
FAKE_PRERELEASE=true
export FAKE_PRERELEASE REQUIRE_STABLE=true
if run_case "a pre-release is refused when only stable is wanted" v1.2.3-rc.1 1 "is a pre-release"; then
  not_called "release download" || fail "assets were downloaded for a pre-release"
fi

reset_fakes
export FAKE_DRAFT=true
if run_case "a draft release is refused" v1.2.3 1 "is a draft"; then
  not_called "release download" || fail "assets were downloaded for a draft"
fi

reset_fakes
export FAKE_VIEW_FAILS=1
run_case "an unreadable release is refused" v1.2.3 1 "cannot read the release" || true

reset_fakes
if run_case "several tags are refused" "$(printf 'v1.2.3\nv1.2.4')" 1 "not exactly one release tag"; then
  [ ! -s "${CALL_LOG}" ] || fail "a call was made for a refused tag"
fi

reset_fakes
run_case "a value that is no tag is refused" "main" 1 "not exactly one release tag" || true

reset_fakes
export FAKE_DOWNLOAD_FAILS=1
run_case "a failed download is refused" v1.2.3 1 "cannot download" || true

reset_fakes
export FAKE_COSIGN_FAILS=1
if run_case "a signature that does not verify stops before the manifest check" v1.2.3 1 "does not verify"; then
  not_called "check " || fail "the manifest was checked after a failed signature"
fi

reset_fakes
export FAKE_CHECK_FAILS=1
run_case "a manifest that fails its check is refused" v1.2.3 1 "failed its check" || true

reset_fakes
export FAKE_OMIT=gitcd_1.2.3_checksums.txt.sigstore.json
run_case "a release without the signature bundle is refused" v1.2.3 1 "exactly one non-empty checksums signature bundle" || true

reset_fakes
export FAKE_OMIT=OstendorfCloud.gitcd.installer.yaml
run_case "a release without one manifest file is refused" v1.2.3 1 "carries no non-empty OstendorfCloud.gitcd.installer.yaml" || true

reset_fakes
export FAKE_EXTRA_CHECKSUMS=1
run_case "two checksums files are refused" v1.2.3 1 "exactly one non-empty checksums file" || true

reset_fakes
mkdir -p "${work}/case/winget"
echo "left over" >"${work}/case/winget/stale"
# run_case recreates the case directory, so the left over file is written by a
# direct call.
CALL_LOG="${work}/calls.log"
GITHUB_OUTPUT="${work}/output"
export CALL_LOG GITHUB_OUTPUT
: >"${CALL_LOG}"
if "${script}" v1.2.3 "${work}/case/winget" >/dev/null 2>"${work}/stderr"; then
  fail "a non-empty work directory: exit status = 0, want non-zero"
elif ! grep -qF "is not empty" "${work}/stderr"; then
  fail "a non-empty work directory: stderr = $(cat "${work}/stderr")"
else
  echo "PASS a non-empty work directory is refused"
fi

finished=yes
if [ "${failures}" -ne 0 ]; then
  echo "${failures} test(s) failed"
  exit 1
fi

echo "all tests passed"
