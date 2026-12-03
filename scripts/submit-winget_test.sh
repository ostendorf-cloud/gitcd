#!/usr/bin/env bash
# Copyright 2026 Simon Ostendorf
# SPDX-License-Identifier: Apache-2.0
# Unit tests for submit-winget.sh. A fake gh stands in for the GitHub API, so
# these run offline and never open a real pull request. The fake keeps its
# state in files and logs every call.
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
script="${script_dir}/submit-winget.sh"
# An explicit template, because macOS mktemp ignores TMPDIR without one.
work="$(mktemp -d "${TMPDIR:-/tmp}/submit-winget-test.XXXXXXXX")"
finished=no
# An old bash can stop a script on an expansion it does not know and still
# exit 0, so a run that did not reach its last line fails here.
trap 'rm -rf "${work}"; if [ "${finished}" != yes ]; then if [ "${failures:-0}" -eq 0 ]; then echo "test script stopped before its last line" >&2; fi; exit 1; fi' EXIT

bin="${work}/bin"
mkdir -p "${bin}"

# The fake gh is steered by environment variables:
#   FAKE_LOGIN             the login of the token's account, default octo
#   FAKE_VERSION_EXISTS    the version directory exists upstream
#   FAKE_PACKAGE_EXISTS    the package directory exists upstream
#   FAKE_PR_LIST           lines of "number<TAB>state<TAB>url<TAB>title"
#   FAKE_OWN_PRS           lines of "number<TAB>state<TAB>url" for the branch
#   FAKE_FORK_EXISTS       the fork exists, FAKE_FORK_PARENT names its parent
#   FAKE_BRANCH_EXISTS     the branch exists on the fork
#   FAKE_ON_BRANCH_SAME    manifest names the branch holds unchanged
#   FAKE_ON_BRANCH_DIFF    manifest names the branch holds with other content
#   FAKE_TEMPLATE_FAILS    the template cannot be read
#   FAKE_FORBIDDEN         an api call that is not a 404 fails on the probe
#   FAKE_PUT_FAILS         a contents PUT fails
#   FAKE_PR_CREATE_FAILS   gh pr create fails
cat <<'FAKE_GH' >"${bin}/gh"
#!/usr/bin/env bash
echo "gh $*" >>"${CALL_LOG}"
upstream="microsoft/winget-pkgs"
login="${FAKE_LOGIN:-octo}"
pkg="manifests/o/OstendorfCloud/gitcd"

not_found() { echo "gh: Not Found (HTTP 404)" >&2; exit 1; }
exists() { [ -n "$1" ] || not_found; }

if [ "$1" = "pr" ] && [ "$2" = "list" ]; then
  printf '%s' "${FAKE_PR_LIST:-}"
  exit 0
fi
if [ "$1" = "pr" ] && [ "$2" = "create" ]; then
  [ -z "${FAKE_PR_CREATE_FAILS:-}" ] || { echo "fake gh: pr create failed" >&2; exit 1; }
  for ((i = 1; i <= $#; i++)); do
    j=$((i + 1))
    [ "${!i}" != "--body-file" ] || cp "${!j}" "${CASE_DIR}/body.md"
    [ "${!i}" != "--title" ] || printf '%s\n' "${!j}" >"${CASE_DIR}/title"
  done
  echo "https://github.com/${upstream}/pull/999"
  exit 0
fi
[ "$1" = "api" ] || { echo "fake gh: unexpected call: $*" >&2; exit 1; }
shift

method=GET
endpoint=""
raw=""
jq=""
content=""
while [ "$#" -gt 0 ]; do
  case "$1" in
  -X) method="$2"; shift ;;
  -H) raw=yes; shift ;;
  --jq) jq="$2"; shift ;;
  --silent) ;;
  -f)
    case "$2" in
    content=*) content="${2#content=}" ;;
    esac
    shift
    ;;
  *) [ -n "${endpoint}" ] || endpoint="$1" ;;
  esac
  shift
done
# The log carries no file content, only that there was some.
sed -i.bak 's#content=[A-Za-z0-9+/=]*#content=<base64>#' "${CALL_LOG}" && rm -f "${CALL_LOG}.bak"

if [ -n "${FAKE_FORBIDDEN:-}" ] && [ "${endpoint}" = "repos/${upstream}/contents/${pkg}/1.2.3" ]; then
  echo "gh: Resource not accessible by personal access token (HTTP 403)" >&2
  exit 1
fi

case "${endpoint}" in
user) echo "${login}" ;;
"repos/${upstream}/contents/.github/PULL_REQUEST_TEMPLATE.md")
  [ -z "${FAKE_TEMPLATE_FAILS:-}" ] || { echo "gh: boom (HTTP 500)" >&2; exit 1; }
  cat "${TEMPLATE_FILE}"
  ;;
"repos/${upstream}") echo "master" ;;
"repos/${upstream}/branches/master") echo "basesha123" ;;
"repos/${upstream}/contents/${pkg}/1.2.3") exists "${FAKE_VERSION_EXISTS:-}" ;;
"repos/${upstream}/contents/${pkg}") exists "${FAKE_PACKAGE_EXISTS:-}" ;;
"repos/${upstream}/pulls?head="*) printf '%s' "${FAKE_OWN_PRS:-}" ;;
"repos/${upstream}/forks")
  touch "${CASE_DIR}/fork-created"
  ;;
"repos/${login}/winget-pkgs")
  if [ -z "${FAKE_FORK_EXISTS:-}" ] && [ ! -e "${CASE_DIR}/fork-created" ]; then not_found; fi
  if [ -n "${jq}" ]; then echo "${FAKE_FORK_PARENT-${upstream}}"; fi
  ;;
"repos/${login}/winget-pkgs/git/ref/heads/OstendorfCloud.gitcd-1.2.3")
  exists "${FAKE_BRANCH_EXISTS:-}"
  ;;
"repos/${login}/winget-pkgs/git/refs") ;;
"repos/${login}/winget-pkgs/contents/${pkg}/1.2.3/"*)
  name="${endpoint##*/}"
  name="${name%%\?*}"
  if [ "${method}" = "PUT" ]; then
    [ -z "${FAKE_PUT_FAILS:-}" ] || { echo "gh: boom (HTTP 500)" >&2; exit 1; }
    printf '%s' "${content}" >"${CASE_DIR}/put-${name}"
    exit 0
  fi
  case " ${FAKE_ON_BRANCH_SAME:-} ${FAKE_ON_BRANCH_DIFF:-} " in
  *" ${name} "*) ;;
  *) not_found ;;
  esac
  if [ -n "${raw}" ]; then
    case " ${FAKE_ON_BRANCH_SAME:-} " in
    *" ${name} "*) cat "${MANIFEST_DIR}/${name}" ;;
    *) echo "old content" ;;
    esac
  else
    echo "sha-of-${name}"
  fi
  ;;
*)
  echo "fake gh: unexpected endpoint: ${endpoint}" >&2
  exit 1
  ;;
esac
FAKE_GH
chmod +x "${bin}/gh"

export PATH="${bin}:${PATH}"
export GH_TOKEN="secret-token-value"
export GITHUB_REPOSITORY="ostendorf-cloud/gitcd"
export FORK_WAIT_SECONDS=0
unset GITHUB_STEP_SUMMARY

id="OstendorfCloud.gitcd"
names=("${id}.yaml" "${id}.installer.yaml" "${id}.locale.en-US.yaml")

# The text of microsoft/winget-pkgs' template as read on 2026-12-03, without
# the emoji of its headings.
TEMPLATE_FILE="${work}/template.md"
export TEMPLATE_FILE
cat <<'EOF' >"${TEMPLATE_FILE}"
<!-- PR Title Format: "New package: Publisher.Name version X.Y.Z" or "Update: Publisher.Name to X.Y.Z" -->

## Description
<!-- Describe what this PR changes. For manifest submissions, include the package name and version. -->

## Checklist
<!-- Place an "x" between the brackets to check an item. e.g: [x] -->

- [ ] Signed the [Contributor License Agreement](https://cla.opensource.microsoft.com)
- [ ] Linked to an issue (if applicable)
  <!-- Example: Resolves #328283 -->
  - Resolves #[Issue Number]

## Manifest Checklist

- [ ] Checked that there aren't other open [pull requests](https://github.com/microsoft/winget-pkgs/pulls) for the same manifest update/change
- [ ] This PR only modifies one (1) manifest
- [ ] Validated manifest locally with `winget validate --manifest <path>` ([validation guide](https://example.invalid/guide))
- [ ] Tested manifest locally with `winget install --manifest <path>`
- [ ] Manifest conforms to the [1.28 schema](https://github.com/microsoft/winget-pkgs/tree/master/doc/manifest/schema/1.28.0)

> **Note:** `<path>` is the directory containing the manifest you're submitting.
EOF

failures=0
fail() {
  echo "FAIL $1"
  failures=$((failures + 1))
}

reset_fakes() {
  unset FAKE_LOGIN FAKE_VERSION_EXISTS FAKE_PACKAGE_EXISTS FAKE_PR_LIST FAKE_OWN_PRS FAKE_FORK_EXISTS FAKE_FORK_PARENT \
    FAKE_BRANCH_EXISTS FAKE_ON_BRANCH_SAME FAKE_ON_BRANCH_DIFF FAKE_TEMPLATE_FAILS FAKE_FORBIDDEN FAKE_PUT_FAILS \
    FAKE_PR_CREATE_FAILS
  SCHEMA=1.28.0
  WITH_TESTED=yes
}

# prepare builds the work directory the verify script would have left.
prepare() {
  rm -rf "${CASE_DIR}"
  mkdir -p "${CASE_DIR}/winget/manifest"
  MANIFEST_DIR="${CASE_DIR}/winget/manifest"
  export MANIFEST_DIR
  printf 'PackageIdentifier: %s\nPackageVersion: 1.2.3\nManifestType: version\nManifestVersion: %s\n' "${id}" "${SCHEMA}" \
    >"${MANIFEST_DIR}/${names[0]}"
  printf 'PackageIdentifier: %s\nPackageVersion: 1.2.3\nManifestType: installer\nManifestVersion: %s\n' "${id}" "${SCHEMA}" \
    >"${MANIFEST_DIR}/${names[1]}"
  printf 'PackageIdentifier: %s\nPackageVersion: 1.2.3\nManifestType: defaultLocale\nManifestVersion: %s\n' "${id}" "${SCHEMA}" \
    >"${MANIFEST_DIR}/${names[2]}"
  if [ "${WITH_TESTED}" = yes ]; then
    echo "digest" >"${CASE_DIR}/winget/tested"
  fi
}

# run_case name tag want_status want_stderr_or_stdout_substring
# Leaves CASE_DIR with the logs for the caller to inspect.
run_case() {
  local case_name="$1" tag="$2" want_status="$3" want_text="$4"

  CASE_DIR="${work}/case"
  CALL_LOG="${CASE_DIR}/calls.log"
  prepare
  : >"${CALL_LOG}"
  export CASE_DIR CALL_LOG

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
  # Both files go to grep directly: with a pipe, cat gets SIGPIPE when grep -q
  # exits early, and pipefail then fails the check although the text matched.
  if [ -n "${want_text}" ] && ! grep -qF -- "${want_text}" "${CASE_DIR}/stdout" "${CASE_DIR}/stderr"; then
    fail "${case_name}: output = $(cat "${CASE_DIR}/stdout" "${CASE_DIR}/stderr"), want it to contain: ${want_text}"
    return 1
  fi
  if grep -rqF "${GH_TOKEN}" "${CASE_DIR}/stdout" "${CASE_DIR}/stderr" "${CALL_LOG}"; then
    fail "${case_name}: the token reached the output or a command line"
    return 1
  fi
  echo "PASS ${case_name}"
}

called() { grep -qF -- "$1" "${CALL_LOG}"; }
not_called() { ! grep -qF -- "$1" "${CALL_LOG}"; }
# no_writes is true when nothing was created, written or opened.
no_writes() {
  not_called "-X POST" && not_called "-X PUT" && not_called "pr create"
}
box() { grep -qF -- "- [x] $1" "${CASE_DIR}/body.md"; }
open_box() { grep -qF -- "- [ ] $1" "${CASE_DIR}/body.md"; }

reset_fakes
FAKE_FORK_EXISTS=1
FAKE_PACKAGE_EXISTS=1
export FAKE_FORK_EXISTS FAKE_PACKAGE_EXISTS
if run_case "an update of a known package opens one pull request" v1.2.3 0 "opened https://github.com/microsoft/winget-pkgs/pull/999"; then
  called "-X POST repos/octo/winget-pkgs/git/refs -f ref=refs/heads/OstendorfCloud.gitcd-1.2.3 -f sha=basesha123" ||
    fail "the branch was not created from the upstream head"
  not_called "-X POST repos/microsoft/winget-pkgs/forks" || fail "a fork was created although one exists"
  for name in "${names[@]}"; do
    [ "$(cat "${CASE_DIR}/put-${name}")" = "$(base64 <"${MANIFEST_DIR}/${name}" | tr -d '\n')" ] || fail "${name} was not put as given"
  done
  [ "$(cat "${CASE_DIR}/title")" = "Update: OstendorfCloud.gitcd to 1.2.3" ] || fail "the title is $(cat "${CASE_DIR}/title")"
  called "pr create --repo microsoft/winget-pkgs --base master --head octo:OstendorfCloud.gitcd-1.2.3" || fail "pr create got the wrong arguments"
  box "Checked that there aren't other open" || fail "the other open pull requests box is not ticked"
  box "This PR only modifies one (1) manifest" || fail "the one manifest box is not ticked"
  box "Validated manifest locally" || fail "the validated box is not ticked"
  box "Tested manifest locally" || fail "the tested box is not ticked"
  box "Manifest conforms to the [1.28 schema]" || fail "the schema box is not ticked"
  open_box "Signed the [Contributor License Agreement]" || fail "the CLA box was touched"
  open_box "Linked to an issue" || fail "the issue box was touched"
  grep -qF "https://github.com/ostendorf-cloud/gitcd/releases/tag/v1.2.3" "${CASE_DIR}/body.md" || fail "the description does not link the release"
  awk '/^## Description/ { d = NR } /Adds `OstendorfCloud.gitcd`/ { a = NR } END { exit !(d && a == d + 2) }' "${CASE_DIR}/body.md" ||
    fail "the description is not under its heading"
fi

reset_fakes
if run_case "a new package gets the new package title and a fork is created" v1.2.3 0 "creating the fork octo/winget-pkgs"; then
  called "-X POST repos/microsoft/winget-pkgs/forks" || fail "no fork was created"
  [ "$(cat "${CASE_DIR}/title")" = "New package: OstendorfCloud.gitcd version 1.2.3" ] || fail "the title is $(cat "${CASE_DIR}/title")"
fi

reset_fakes
FAKE_FORK_EXISTS=1
FAKE_PACKAGE_EXISTS=1
FAKE_BRANCH_EXISTS=1
FAKE_ON_BRANCH_SAME="${names[0]} ${names[1]}"
FAKE_ON_BRANCH_DIFF="${names[2]}"
export FAKE_FORK_EXISTS FAKE_PACKAGE_EXISTS FAKE_BRANCH_EXISTS FAKE_ON_BRANCH_SAME FAKE_ON_BRANCH_DIFF
if run_case "a run that died halfway continues on its branch and rewrites only what differs" v1.2.3 0 "continuing on it"; then
  not_called "git/refs" || fail "the branch was created again"
  [ ! -e "${CASE_DIR}/put-${names[0]}" ] && [ ! -e "${CASE_DIR}/put-${names[1]}" ] || fail "an unchanged file was put again"
  [ -e "${CASE_DIR}/put-${names[2]}" ] || fail "the changed file was not put"
  called "-f sha=sha-of-${names[2]}" || fail "the put of the changed file carries no sha of the old one"
fi

reset_fakes
FAKE_VERSION_EXISTS=1
export FAKE_VERSION_EXISTS
if run_case "a version that is in winget-pkgs ends the run without writes" v1.2.3 0 "already in microsoft/winget-pkgs"; then
  no_writes || fail "something was written"
fi

reset_fakes
FAKE_PACKAGE_EXISTS=1
FAKE_PR_LIST="$(printf '5\tOPEN\thttps://example.invalid/5\tUpdate: OstendorfCloud.gitcd to 1.2.3')"
export FAKE_PACKAGE_EXISTS FAKE_PR_LIST
if run_case "an open pull request for the version ends the run without writes" v1.2.3 0 "open pull request for OstendorfCloud.gitcd 1.2.3 exists"; then
  no_writes || fail "something was written"
fi

reset_fakes
FAKE_PACKAGE_EXISTS=1
FAKE_PR_LIST="$(printf '5\tMERGED\thttps://example.invalid/5\tUpdate: OstendorfCloud.gitcd to 1.2.3')"
export FAKE_PACKAGE_EXISTS FAKE_PR_LIST
if run_case "a merged pull request for the version ends the run without writes" v1.2.3 0 "is merged, nothing to submit"; then
  no_writes || fail "something was written"
fi

reset_fakes
FAKE_PACKAGE_EXISTS=1
FAKE_PR_LIST="$(printf '5\tCLOSED\thttps://example.invalid/5\tUpdate: OstendorfCloud.gitcd to 1.2.3')"
export FAKE_PACKAGE_EXISTS FAKE_PR_LIST
if run_case "a pull request closed without a merge needs a person" v1.2.3 1 "closed without a merge"; then
  no_writes || fail "something was written"
fi

reset_fakes
FAKE_PACKAGE_EXISTS=1
FAKE_PR_LIST="$(printf '5\tOPEN\thttps://example.invalid/5\tUpdate: OstendorfCloud.gitcd to 1.2.30')"
export FAKE_PACKAGE_EXISTS FAKE_PR_LIST
if run_case "1.2.30 is not 1.2.3" v1.2.3 0 "another open pull request"; then
  called "pr create" || fail "no pull request was opened"
  open_box "Checked that there aren't other open" || fail "the other open pull requests box is ticked although another one is open"
  box "This PR only modifies one (1) manifest" || fail "the one manifest box is not ticked"
fi

reset_fakes
FAKE_PACKAGE_EXISTS=1
FAKE_PR_LIST="$(printf '5\tOPEN\thttps://example.invalid/5\tUpdate: OstendorfCloud.gitcd to 11.2.3')"
export FAKE_PACKAGE_EXISTS FAKE_PR_LIST
run_case "11.2.3 is not 1.2.3" v1.2.3 0 "another open pull request" || true

reset_fakes
FAKE_PACKAGE_EXISTS=1
FAKE_OWN_PRS="$(printf '7\tOPEN\thttps://example.invalid/7')"
export FAKE_PACKAGE_EXISTS FAKE_OWN_PRS
if run_case "an open pull request found by the branch ends the run without writes" v1.2.3 0 "open pull request for OstendorfCloud.gitcd 1.2.3 exists"; then
  no_writes || fail "something was written"
fi

reset_fakes
FAKE_FORK_EXISTS=1
FAKE_FORK_PARENT=someone/else
export FAKE_FORK_EXISTS FAKE_FORK_PARENT
if run_case "a repository that is no fork of winget-pkgs is refused" v1.2.3 1 "is not a fork of microsoft/winget-pkgs"; then
  no_writes || fail "something was written"
fi

reset_fakes
SCHEMA=1.9.0
FAKE_FORK_EXISTS=1
export FAKE_FORK_EXISTS
if run_case "the schema box stays open when the versions differ" v1.2.3 0 ""; then
  open_box "Manifest conforms to the" || fail "the schema box was ticked for another schema"
fi

reset_fakes
FAKE_FORBIDDEN=1
export FAKE_FORBIDDEN
if run_case "a 403 is not taken for a missing version" v1.2.3 1 "cannot read"; then
  no_writes || fail "something was written"
fi

reset_fakes
FAKE_TEMPLATE_FAILS=1
export FAKE_TEMPLATE_FAILS
if run_case "an unreadable template stops before anything is written" v1.2.3 1 "cannot read the pull request template"; then
  no_writes || fail "something was written"
fi

reset_fakes
FAKE_FORK_EXISTS=1
FAKE_PUT_FAILS=1
export FAKE_FORK_EXISTS FAKE_PUT_FAILS
if run_case "a failed put opens no pull request" v1.2.3 1 ""; then
  not_called "pr create" || fail "a pull request was opened"
fi

reset_fakes
FAKE_FORK_EXISTS=1
FAKE_PR_CREATE_FAILS=1
export FAKE_FORK_EXISTS FAKE_PR_CREATE_FAILS
run_case "a failed pull request says the branch stays and to run again" v1.2.3 1 "stays, run again" || true

reset_fakes
WITH_TESTED=no
if run_case "a manifest that was not matched against a tested one is refused" v1.2.3 1 "was not matched against a tested one"; then
  [ ! -s "${CALL_LOG}" ] || fail "a call was made"
fi

reset_fakes
if run_case "a pre-release tag is refused" v1.2.3-rc.1 1 "is not a plain vMAJOR.MINOR.PATCH tag"; then
  [ ! -s "${CALL_LOG}" ] || fail "a call was made"
fi

reset_fakes
if run_case "a build metadata tag is refused" v1.2.3+b1 1 "is not a plain vMAJOR.MINOR.PATCH tag"; then
  [ ! -s "${CALL_LOG}" ] || fail "a call was made"
fi

# A fourth file in the manifest directory is refused before any call.
reset_fakes
CASE_DIR="${work}/case"
CALL_LOG="${CASE_DIR}/calls.log"
prepare
echo "extra" >"${MANIFEST_DIR}/extra.yaml"
: >"${CALL_LOG}"
export CASE_DIR CALL_LOG
if "${script}" v1.2.3 "${CASE_DIR}/winget" >/dev/null 2>"${work}/stderr"; then
  fail "an extra manifest file: exit status = 0, want non-zero"
elif ! grep -qF "exactly three files" "${work}/stderr" || [ -s "${CALL_LOG}" ]; then
  fail "an extra manifest file: stderr = $(cat "${work}/stderr")"
else
  echo "PASS an extra manifest file is refused"
fi

# A missing token is refused before any call.
reset_fakes
CASE_DIR="${work}/case"
CALL_LOG="${CASE_DIR}/calls.log"
prepare
: >"${CALL_LOG}"
export CASE_DIR CALL_LOG
if env -u GH_TOKEN "${script}" v1.2.3 "${CASE_DIR}/winget" >/dev/null 2>"${work}/stderr"; then
  fail "a missing token: exit status = 0, want non-zero"
elif ! grep -qF "GH_TOKEN is not set" "${work}/stderr" || [ -s "${CALL_LOG}" ]; then
  fail "a missing token: stderr = $(cat "${work}/stderr")"
else
  echo "PASS a missing token is refused"
fi

finished=yes
if [ "${failures}" -ne 0 ]; then
  echo "${failures} test(s) failed"
  exit 1
fi

echo "all tests passed"
