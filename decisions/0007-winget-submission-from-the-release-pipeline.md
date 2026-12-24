---
status: accepted
date: 2026-12-03
---

# 7. Submit the winget manifest from the release pipeline

## Context

- ADR 0005 has the pipeline generate the manifest and the owner submit it by hand, so no
  credential for `microsoft/winget-pkgs` exists. The owner decided on 2026-12-03 to automate
  the submission (issue 88).
- A pull request against `microsoft/winget-pkgs` needs a token of an account that can write to
  its own fork and open a pull request upstream. The release workflow has none.
- A GitHub Actions secret lives in the repository or in an environment. An environment can
  require reviewers and limit the branches that may deploy to it. Environments and secrets are
  infrastructure as code in the owner's infrastructure repository.
- The manifest files are not signed. Their installer checksums equal the signed checksums file
  (ADR 0004), which `scripts/check-winget-manifest.sh` verifies.
- Only a stable release goes in. The policy of `microsoft/winget-pkgs` for pre-release versions
  was not looked up.
- The winget client runs on Windows only. The runner session there is an administrator session, and
  `winget settings --enable LocalManifestFiles` needs that.

## Options

- GoReleaser uploads the pull request (`skip_upload` off): the token would sit in the job that
  signs and publishes, with `id-token: write`. Lost to the narrower job.
- A third party action such as winget-releaser or Komac: another action with the token in the
  release path, and a second download that works the checksums out. Not evaluated further.
- `wingetcreate` in the job: it works the checksums out from a download, and its handling of a
  zip with a nested portable file is not documented in the pages read. Lost.
- A fine grained token: believed not to reach a repository the account does not own, and not
  checked. Lost until shown otherwise.
- Staying manual (ADR 0005): no credential, one pull request per release by hand. Lost to the
  owner's decision of 2026-12-03.

## Decision

The release workflow opens the `microsoft/winget-pkgs` pull request for a stable release, with a
secret that only one job of the protected environment `winget-submission` can read.

- The token is a classic personal access token of the owner with the scope `public_repo`. The
  owner creates it by hand and stores it as the environment secret `WINGET_PKGS_TOKEN`.
- The environment allows deployments from `main` only. The release workflow runs on `main`, so a
  fork, another branch or a pull request run cannot read the secret.
- `winget-test` runs for every tag on a Windows runner without the secret. It verifies the signed
  checksums and the manifest, then runs `winget validate`, `winget install`, `gitcd` and
  `winget uninstall`. For a pre-release it is the whole rehearsal: nothing is submitted.
- `winget-submit` needs a green `winget-test`, runs on Linux for a plain `vMAJOR.MINOR.PATCH`
  tag only and passes the secret to one step. That step runs `scripts/submit-winget.sh` with
  `gh`. No third party action sees the token.
- The submit job downloads the manifest again, verifies it again and refuses it unless its
  digest equals the one `winget-test` tested. The files go in as the release attached them.
- The script creates the fork and the branch through the API, never clones, and ends without a
  second pull request when the version or a pull request for it exists already.

## Consequences

- The token of a personal account is a standing credential. `public_repo` grants write access
  to every public repository that account can write to, not only to the fork. A leak is worse
  than the manual path ever risked.
- A classic token expires or is revoked. A submission then fails with a red job after the
  release is public. The manual steps in `docs/install.md` stay as the fallback.
- The environment and the secret are infrastructure as code. Until the infrastructure
  repository holds them, the owner creates them by hand, and that state is not reviewed.
- The pull request carries the owner's name, and the template boxes for validated and tested
  are ticked by the job. A change of the template text leaves a box open without failing.
- The workflow itself never ran when this was written. The exit code handling of
  `winget validate` and the `Links` path of `winget install` come from the probe on the hosted
  Windows images (winget 1.11.510) recorded in a comment of issue 88, run with a v0.1.0 manifest.
- The submit job trusts the `PATH` the pinned mise action sets, as the release job does. That
  action never receives the token, only the last step of the job does.
- The job relies on the structure of the `microsoft/winget-pkgs` repository: the package path,
  the default branch `master` and the template. A change there fails or skips a step.

## References

- Issue 88. ADR 0005, superseded. ADR 0004 for the signature.
- `.github/workflows/release.yaml`, `scripts/verify-winget-release.sh`,
  `scripts/submit-winget.sh`.
- Secret creation, the rehearsal and the manual fallback: `docs/install.md`.
