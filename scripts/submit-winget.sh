#!/usr/bin/env bash
# Copyright 2026 Simon Ostendorf
# SPDX-License-Identifier: Apache-2.0
#
# Usage: submit-winget.sh <tag> <work dir>
#
# Opens the pull request at microsoft/winget-pkgs for one stable release, from
# the manifest set verify-winget-release.sh left in <work dir>/manifest. The
# files are submitted as the release attached them, never rebuilt: their
# checksums are the signed ones (decisions/0007-winget-submission-from-the-release-pipeline.md).
#
# Nothing is cloned: the repository is several gigabytes. The branch lives on
# the owner's fork, created from the upstream head, and the three files go in
# through the contents API.
#
# Order, and why it is safe to run again:
#   1. the tag must be a plain vMAJOR.MINOR.PATCH tag;
#   2. the pull request template and the upstream head are read first, so a
#      failure there leaves nothing behind;
#   3. the version already in winget-pkgs, or a pull request for it, open,
#      merged or closed, ends the run before anything is written. An open or
#      merged one is reported and is a success, a closed one is not: a person
#      decides whether to submit again;
#   4. the fork and the branch are created when missing, a file the branch
#      already holds unchanged is left alone. A run that died halfway
#      continues on its own branch;
#   5. one pull request is opened with the repository's template text.
#
# The template boxes the job really backs are ticked, the rest stay open:
#   - no other open pull request for the package: checked in step 3;
#   - one manifest only: the verify step demands exactly three files;
#   - validated and tested locally: the script refuses to run unless
#     <work dir>/tested exists, which verify-winget-release.sh writes only when
#     the manifest equals, byte for byte, the one the Windows job validated and
#     installed;
#   - the schema version: only when the template's number is the manifest's.
# The Contributor License Agreement and the issue link are never ticked.
#
# GH_TOKEN is the classic personal access token of the submitting account, scope
# public_repo, the environment secret of release.yaml. It is read by gh only,
# never printed, never put on a command line or into a file. GITHUB_REPOSITORY
# names this repository for the link in the description.
set -euo pipefail

if [ "$#" -ne 2 ]; then
  echo "usage: $0 <tag> <work dir>" >&2
  exit 2
fi

tag="$1"
work="$2"
upstream="${WINGET_PKGS_REPOSITORY:-microsoft/winget-pkgs}"
fork_wait="${FORK_WAIT_SECONDS:-5}"
id="OstendorfCloud.gitcd"
manifest_names=("${id}.yaml" "${id}.installer.yaml" "${id}.locale.en-US.yaml")

: "${GH_TOKEN:?GH_TOKEN is not set: the environment secret for microsoft/winget-pkgs is missing, see https://docs.gitcd.ostendorf.cloud/getting-started/install}"
: "${GITHUB_REPOSITORY:?GITHUB_REPOSITORY must name the repository the release belongs to}"

# The manifest of a stable release only. verify-winget-release.sh already
# refused a release flagged as a pre-release, this stops a tag spelled like one.
if ! [[ ${tag} =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "${tag} is not a plain vMAJOR.MINOR.PATCH tag, nothing is submitted" >&2
  exit 1
fi
version="${tag#v}"
version_re="${version//./\\.}"

manifest="${work}/manifest"
for name in "${manifest_names[@]}"; do
  if [ ! -s "${manifest}/${name}" ]; then
    echo "the verified manifest file ${manifest}/${name} is missing or empty" >&2
    exit 1
  fi
done
count="$(find "${manifest}" -mindepth 1 | wc -l | tr -d ' ')"
if [ "${count}" -ne 3 ]; then
  echo "the manifest directory must hold exactly three files, has ${count} entries" >&2
  exit 1
fi

# The manifest must be the one the Windows job validated and installed.
# verify-winget-release.sh writes this file only when it compared the digests.
if [ ! -s "${work}/tested" ]; then
  echo "the manifest was not matched against a tested one (no ${work}/tested), nothing is submitted" >&2
  exit 1
fi

tmp="$(mktemp -d "${TMPDIR:-/tmp}/submit-winget.XXXXXXXX")"
trap 'rm -rf "${tmp}"' EXIT

# summary appends one line to the job summary when the runner provides one.
summary() {
  echo "$1"
  if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
    echo "$1" >>"${GITHUB_STEP_SUMMARY}"
  fi
}

# probe <endpoint> returns 0 when the endpoint exists and 1 on a 404. Any other
# failure (token, 5xx, rate limit) stops the script instead of being taken for
# "missing".
probe() {
  if gh api "$1" --silent 2>"${tmp}/api-error"; then
    return 0
  elif grep -q "HTTP 404" "${tmp}/api-error"; then
    return 1
  fi
  echo "cannot read $1" >&2
  exit 1
}

# 2. Everything read-only first.
login="$(gh api user --jq .login)"
if ! [[ ${login} =~ ^[A-Za-z0-9-]+$ ]]; then
  echo "unexpected login of the token's account" >&2
  exit 1
fi
repo_name="${upstream#*/}"
fork="${login}/${repo_name}"
branch="${id}-${version}"
package_path="manifests/o/OstendorfCloud/gitcd"
echo "submitting ${id} ${version} as ${login}"

template="${tmp}/template.md"
if ! gh api -H "Accept: application/vnd.github.raw+json" "repos/${upstream}/contents/.github/PULL_REQUEST_TEMPLATE.md" >"${template}" ||
  [ ! -s "${template}" ]; then
  echo "cannot read the pull request template of ${upstream}" >&2
  exit 1
fi
base="$(gh api "repos/${upstream}" --jq .default_branch)"
base_sha="$(gh api "repos/${upstream}/branches/${base}" --jq .commit.sha)"
if [ -z "${base}" ] || [ -z "${base_sha}" ]; then
  echo "cannot read the head of ${upstream}" >&2
  exit 1
fi

# 3. Is the version there already, or on its way?
if probe "repos/${upstream}/contents/${package_path}/${version}"; then
  summary "${id} ${version} is already in ${upstream}, nothing to submit"
  exit 0
fi
new_package=true
if probe "repos/${upstream}/contents/${package_path}"; then
  new_package=false
fi

# handle_same_version <state> <url> ends the run for a pull request of this very
# version. A closed one that was not merged needs a person.
handle_same_version() {
  case "$1" in
  OPEN)
    summary "an open pull request for ${id} ${version} exists, no second one is opened: $2"
    exit 0
    ;;
  MERGED)
    summary "a pull request for ${id} ${version} is merged, nothing to submit: $2"
    exit 0
    ;;
  *)
    summary "a pull request for ${id} ${version} was closed without a merge, no new one is opened: $2"
    echo "Look at why it was closed and submit by hand if it should go in, see https://docs.gitcd.ostendorf.cloud/getting-started/install" >&2
    exit 1
    ;;
  esac
}

# Pull requests of the package by title, whoever opened them. The search index
# lags behind a pull request that was just created, so the branch lookup below
# covers the pull request this script opens itself.
open_others=0
if ! found="$(gh pr list --repo "${upstream}" --state all --search "${id} in:title" --limit 100 \
  --json number,state,title,url \
  --jq ".[] | select(.title | contains(\"${id}\")) | [.number, .state, .url, .title] | @tsv")"; then
  echo "cannot list the pull requests of ${upstream}" >&2
  exit 1
fi
while IFS=$'\t' read -r number state url title; do
  if [ -z "${number}" ]; then
    continue
  fi
  if [[ ${title} =~ (^|[^0-9.])${version_re}($|[^0-9]) ]]; then
    handle_same_version "${state}" "${url}"
  elif [ "${state}" = "OPEN" ]; then
    open_others=$((open_others + 1))
    echo "another open pull request for ${id}: ${url}"
  fi
done <<<"${found}"

if ! own="$(gh api "repos/${upstream}/pulls?head=${login}:${branch}&state=all" \
  --jq '.[] | [.number, (if .merged_at then "MERGED" elif .state == "open" then "OPEN" else "CLOSED" end), .html_url] | @tsv')"; then
  echo "cannot list the pull requests of the branch ${branch}" >&2
  exit 1
fi
while IFS=$'\t' read -r number state url; do
  if [ -n "${number}" ]; then
    handle_same_version "${state}" "${url}"
  fi
done <<<"${own}"

# 4. The fork and the branch.
if probe "repos/${fork}"; then
  parent="$(gh api "repos/${fork}" --jq '.parent.full_name // ""')"
  if [ "${parent}" != "${upstream}" ]; then
    echo "${fork} exists but is not a fork of ${upstream}" >&2
    exit 1
  fi
else
  echo "creating the fork ${fork}"
  gh api -X POST "repos/${upstream}/forks" --silent
  ready=false
  for _ in $(seq 1 30); do
    if probe "repos/${fork}"; then
      ready=true
      break
    fi
    sleep "${fork_wait}"
  done
  if [ "${ready}" != true ]; then
    echo "the fork ${fork} did not appear in time, run again" >&2
    exit 1
  fi
fi

if probe "repos/${fork}/git/ref/heads/${branch}"; then
  echo "the branch ${branch} exists on ${fork}, continuing on it"
else
  echo "creating the branch ${branch} on ${fork} from ${base_sha}"
  gh api -X POST "repos/${fork}/git/refs" -f "ref=refs/heads/${branch}" -f "sha=${base_sha}" --silent
fi

if [ "${new_package}" = true ]; then
  title="New package: ${id} version ${version}"
else
  title="Update: ${id} to ${version}"
fi

for name in "${manifest_names[@]}"; do
  endpoint="repos/${fork}/contents/${package_path}/${version}/${name}"
  sha=""
  if sha="$(gh api "${endpoint}?ref=${branch}" --jq .sha 2>"${tmp}/api-error")"; then
    current="${tmp}/current"
    if ! gh api -H "Accept: application/vnd.github.raw+json" "${endpoint}?ref=${branch}" >"${current}"; then
      echo "cannot read ${name} from the branch ${branch}" >&2
      exit 1
    fi
    if cmp -s "${current}" "${manifest}/${name}"; then
      echo "${name} is up to date on the branch"
      continue
    fi
  elif grep -q "HTTP 404" "${tmp}/api-error"; then
    sha=""
  else
    echo "cannot read ${name} from the branch ${branch}" >&2
    exit 1
  fi
  echo "writing ${name} to the branch"
  put_args=(
    -X PUT "${endpoint}"
    -f "message=${title}"
    -f "branch=${branch}"
    -f "content=$(base64 <"${manifest}/${name}" | tr -d '\n')"
  )
  if [ -n "${sha}" ]; then
    put_args+=(-f "sha=${sha}")
  fi
  gh api "${put_args[@]}" --silent
done

# 5. The pull request: the repository's template, as it reads today.
body="${tmp}/body.md"
description="${tmp}/description.md"
{
  echo "Adds \`${id}\` version ${version}, generated by the release pipeline of https://github.com/${GITHUB_REPOSITORY}."
  echo "The manifest files are the ones attached to https://github.com/${GITHUB_REPOSITORY}/releases/tag/${tag}."
  echo "Their installer checksums equal the signed checksums file of that release."
} >"${description}"
awk -v f="${description}" '
  { print }
  /^## .*Description/ && !done {
    print ""
    while ((getline line < f) > 0) print line
    close(f)
    done = 1
  }
  END { if (!done) exit 3 }
' "${template}" >"${body}" || {
  # A template without the heading still gets the description, on top.
  cat "${description}" - <"${template}" >"${body}"
}

# tick <text> turns the open box whose line holds the text into a ticked one.
tick() {
  awk -v pat="$1" 'index($0, "- [ ] ") == 1 && index($0, pat) > 0 { $0 = "- [x] " substr($0, 7) } { print }' \
    "${body}" >"${body}.new"
  mv "${body}.new" "${body}"
}

if [ "${open_others}" -eq 0 ]; then
  tick "Checked that there aren't other open"
fi
tick "This PR only modifies one (1) manifest"
tick 'Validated manifest locally with `winget validate'
tick 'Tested manifest locally with `winget install'
template_schema="$(sed -n -E 's/.*conforms to the \[([0-9]+\.[0-9]+) schema\].*/\1/p' "${template}" | head -n 1)"
manifest_schema="$(sed -n -E 's/^ManifestVersion: ([0-9]+\.[0-9]+)\.[0-9]+$/\1/p' "${manifest}/${id}.installer.yaml" | head -n 1)"
if [ -n "${template_schema}" ] && [ "${template_schema}" = "${manifest_schema}" ]; then
  tick "conforms to the [${template_schema} schema]"
fi

echo "opening the pull request"
if ! pr_url="$(gh pr create --repo "${upstream}" --base "${base}" --head "${login}:${branch}" --title "${title}" --body-file "${body}")"; then
  echo "cannot open the pull request, the branch ${branch} on ${fork} stays, run again" >&2
  exit 1
fi
summary "opened ${pr_url}"
