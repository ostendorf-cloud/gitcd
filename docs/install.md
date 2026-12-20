# Install

## Homebrew

On macOS and Linux:

```sh
brew install ostendorf-cloud/tap/gitcd
gitcd version
```

- The formula comes from `ostendorf-cloud/homebrew-tap`, written by gitcd's release pipeline.
- Each release replaces the formula. `brew upgrade gitcd` follows it. The formula has no
  `version` line, Homebrew reads the version from the download URL.
- The formula installs `git` as a dependency, since the commands that touch repositories shell
  out to git.
- Why a formula and not a cask: `decisions/0003-homebrew-formula-not-cask.md`.

## winget

On Windows, once the first manifest pull request to `microsoft/winget-pkgs` is merged:

```powershell
winget install OstendorfCloud.gitcd
gitcd version
```

- Not available yet. The first release has to exist and its manifest pull request has to be
  merged first, see "Submitting to winget" below. Until then use a release archive.
- The package is the `zip` archive of the release for `x64` or `arm64`. winget installs the
  portable `gitcd.exe` and adds the alias `gitcd` to the `PATH`. The manifest also lists the
  moniker `gitcd`.
- The manifest declares `Git.Git` as a dependency, since the commands that touch repositories
  shell out to git.
- `winget upgrade OstendorfCloud.gitcd` follows each version whose pull request to
  `microsoft/winget-pkgs` is merged.

### Shell integration on PowerShell

The manifest cannot change the shell, so `cd` does not change the directory after a plain
install. Add this line to the PowerShell profile (`notepad $PROFILE`) to turn the integration on:

```powershell
Invoke-Expression (gitcd shell-init pwsh | Out-String)
```

- `pwsh` is PowerShell 7. Windows PowerShell 5.1 uses `powershell`, which prints the identical
  snippet. See `shell-init` in `docs/commands.md`.
- The snippet defines a `gitcd` function that changes the directory for `clone`, `path` and
  `cd`, and registers tab completion for `cd`.
- `shell-init` knows no Command Prompt (`cmd.exe`). There `gitcd path <query>` still prints
  the path, but nothing changes the directory.

## From source

With [mise](https://mise.jdx.dev) installed. mise installs `task` and Go:

```sh
mise trust
mise install
task build
```

- Run `mise x -- task build` when mise is not activated in the shell.
- `task build` writes `bin/gitcd`, built with the Go version `mise.toml` pins.
  `go build -o bin/gitcd ./cmd/gitcd` does the same with any Go that `go.mod` allows, which
  names the minimum version.
- The release pipeline sets the version, the commit and the build date. A binary built from
  source reports `gitcd dev (commit none, built unknown)`.

## Release archives

Every release on GitHub carries a `tar.gz` per Linux and macOS system and a `zip` for Windows,
for `amd64` and `arm64`, with a checksums file and its signature bundle. It also carries
`gitcd.rb`, the formula the build generated. The pipeline pushes that file to the tap, `brew`
does not read it from there. Three more files are the winget manifest set the build generated
(`OstendorfCloud.gitcd.yaml`, `OstendorfCloud.gitcd.installer.yaml` and
`OstendorfCloud.gitcd.locale.en-US.yaml`). The `winget-submit` job of the release workflow
reads them back from the release and submits them. That makes twelve assets.

## Verify a download

Every release carries a signature bundle for its checksums file. It shows that this repository's
release workflow produced the checksums, and the checksums cover the archives. You need the
`cosign` CLI.

```sh
tag=v1.2.3
archive=gitcd_linux_amd64.tar.gz
version="${tag#v}"
checksums="gitcd_${version}_checksums.txt"
base="https://github.com/ostendorf-cloud/gitcd/releases/download/${tag}"

curl -fsSLO "${base}/${checksums}" &&
  curl -fsSLO "${base}/${checksums}.sigstore.json" &&
  curl -fsSLO "${base}/${archive}" &&
  cosign verify-blob "${checksums}" \
    --bundle "${checksums}.sigstore.json" \
    --certificate-identity "https://github.com/ostendorf-cloud/gitcd/.github/workflows/release.yaml@refs/heads/main" \
    --certificate-oidc-issuer "https://token.actions.githubusercontent.com" &&
  test -s "${archive}" &&
  line="$(grep -F "  ${archive}" "${checksums}")" &&
  printf '%s\n' "${line}" | sha256sum -c -
```

- On macOS use `shasum -a 256 -c -` in place of `sha256sum -c -`. Do not use `sha256sum
  --ignore-missing` there: the `sha256sum` that macOS ships exits 0 when it verified nothing.
- The chain stops at the first failure: a failed download, a signature that does not verify, a
  missing archive, no line for the archive in the checksums file, or a hash that differs.
- `cosign verify-blob` exits non-zero when the bundle does not match the checksums file or the
  identity. Do not go on in that case.
- A `grep` that finds no line for the archive fails the chain before the hash check runs.

What the check proves:

- The checksums file was signed by a run of `release.yaml` of this repository on `main`.
- The archive you downloaded matches the hash in that signed file.
- The signature is recorded in the public Rekor transparency log.

What it does not prove:

- It does not tie the files to a version. The archive names carry no version and the checksums
  file lists none. Only the file name of the checksums file does, and a name is not signed.
- A genuine older release passes too. Serving the files of an older release in place of the one
  you asked for, or a downgrade, is not prevented.
- `cosign verify-blob` has an optional `--certificate-github-workflow-sha` flag, the commit the
  run was based upon. The run is a push to `main`, so it is usually the commit the tag points
  to. The exception is a draft resumed by a later run: a later push to `main` then signs, and
  the commit is that later one. Pass the flag with the tag's commit to narrow the check, and
  expect it to fail for such a release. This was not tried on a real release.
- A compromised workflow signs whatever it builds, and the check says nothing about the code.
- The identity contains the workflow path and the branch. If `release.yaml` is renamed or
  moved, releases made after that carry the new path.

## Signing identity

For maintainers and the infrastructure repository. Keyless signing has no key and adds no secret.

- Issuer: `https://token.actions.githubusercontent.com`.
- Identity: `https://github.com/ostendorf-cloud/gitcd/.github/workflows/release.yaml@refs/heads/main`.
- Log: the public Rekor instance of Sigstore.
- Permission: `id-token: write` on the `release` job only.
- Decision and alternatives: `decisions/0004-keyless-signing.md`.

## Publisher identity for winget

For maintainers and the infrastructure repository. winget has no account of its own. The
pipeline holds one secret for it.

- Package identifier: `OstendorfCloud.gitcd`. Moniker: `gitcd`.
- Publisher name: `Ostendorf Cloud`. The identifier and the folder
  `manifests/o/OstendorfCloud/gitcd/` in `microsoft/winget-pkgs` are claimed by the first merged
  pull request.
- Submitter: the owner's personal GitHub account. No organisation account or app exists.
- Secret: `WINGET_PKGS_TOKEN`, a classic personal access token of the owner with the scope
  `public_repo`, stored as a secret of the environment `winget-submission`. Only the
  `winget-submit` job reads it, and only its last step.
- Environment: `winget-submission` of `ostendorf-cloud/gitcd`, deployments allowed from `main`
  only. Required reviewers are not set, the job runs unattended.
- Rotation: a classic token has the expiry the owner chose. Create a new one and replace the
  secret before it runs out. A red `winget-submit` job after a release is the usual sign.
- Secrets and environments are infrastructure as code. The infrastructure repository takes over
  the environment, its branch rule and the secret slot
  (<https://github.com/ostendorf-cloud/infrastructure/issues/14>). The token value stays the
  owner's. The manual steps below apply until that change is applied.
- Decision and alternatives: `decisions/0007-winget-submission-from-the-release-pipeline.md`.
  It supersedes `decisions/0005-winget-manifest-semi-automatic.md`.

### Create the secret

For the owner, once, before the first stable release. Create the token at
<https://github.com/settings/tokens> as a classic token with the scope `public_repo` and an
expiry. Copy it only into the next command, never into a file, an issue or a chat.

1. Create the environment `winget-submission` in the repository settings under Environments.
   Set "Deployment branches and tags" to "Selected branches and tags" and add the rule `main`.
2. Store the token as the environment secret. `gh` asks for the value, and the value never
   appears on the command line or in the shell history:

   ```sh
   gh secret set WINGET_PKGS_TOKEN --env winget-submission --repo ostendorf-cloud/gitcd
   ```

   In a script, pipe the value in on standard input from the place that holds it.
3. Check that the secret exists with `gh secret list --env winget-submission --repo
   ostendorf-cloud/gitcd`. It shows names and dates, never values.

How `gh secret set` prompts and reads standard input was not checked against `gh secret set
--help` for this change.

## Submitting to winget

The release workflow submits each stable release. The manifest names published release assets,
so the jobs start once the `release` job published the release.

- `winget-test` runs for every tag on a Windows runner and holds no credential for
  `microsoft/winget-pkgs`. It runs `scripts/verify-winget-release.sh`: the release is published,
  the checksums file verifies against the signature bundle and the identity of `release.yaml` on
  `main`, and `scripts/check-winget-manifest.sh` accepts the three files. Then it runs
  `winget validate`, `winget install` from the local files, `gitcd version`, `gitcd --version`
  and `gitcd`, and `winget uninstall`.
- `winget-submit` needs a green `winget-test`. It runs for a plain `vMAJOR.MINOR.PATCH` tag only,
  in the environment `winget-submission`. It verifies the release again and refuses a manifest
  whose digest differs from the tested one. `scripts/submit-winget.sh` then puts the three files
  on a branch of the owner's fork and opens the pull request with the repository's template.
- The job does not tick the box for the Contributor License Agreement or the linked issue. The
  owner signs the agreement once, on the first pull request.
- A version that is in `microsoft/winget-pkgs`, or has an open or merged pull request, ends the
  job green without a second one. A pull request closed without a merge ends it red: look at why
  and submit by hand if it should go in.
- A red job leaves the release as it is. "Re-run failed jobs" runs `winget-test`, if that
  failed, and `winget-submit` again. A run on a branch other than `main` cannot read the secret.

### Rehearsal for a pre-release

A pre-release tag (`rc`, `beta`, `alpha`) runs `winget-test` and stops there. The release, the
checksums, the manifest check and the Windows install are exercised, nothing is submitted, and
the job `winget-submit` is skipped. The policy of `microsoft/winget-pkgs` for pre-release
versions was not looked up.

## Submitting to winget by hand

Fallback for the owner, on Windows, when the job fails or the secret is not there yet. The release
attaches the manifest set, the owner files the pull request. Wait for the release to be public.

Submit only stable releases. A release of a pre-release tag carries a manifest too, since the
release script treats every tag alike. Never submit that one.

First version:

1. Download the three `OstendorfCloud.gitcd*.yaml` assets of the release into one empty folder,
   and the checksums file with its signature bundle. Verify the checksums file with
   `cosign verify-blob`, see "Verify a download". The manifest files are not signed
   themselves. Then run the check on the three files from a checkout of the same tag, in a bash
   such as the one Git for Windows ships, and do not submit unless it exits 0:

   ```sh
   scripts/check-winget-manifest.sh <downloaded folder> <tag> <verified checksums file>
   ```

   It compares every line with the generated template, every URL with this repository's
   release download of the tag and every `sha256` with the verified checksums file. The two
   installer entries, `arm64` and `x64`, may come in either order, since GoReleaser lists them
   in the order its archives finish. It was not run on Windows.
2. Fork `microsoft/winget-pkgs` with the personal account and clone it. Create a branch.
3. Copy the three files unchanged into `manifests/o/OstendorfCloud/gitcd/<version>/`, with
   `<version>` the tag without its `v`. The file names stay as they are.
4. Run `winget validate --manifest manifests/o/OstendorfCloud/gitcd/<version>`. Optionally
   install from the folder with `winget install --manifest <folder>` after enabling local
   manifest files in the winget settings, as the repository's `doc/Authoring.md` describes.
5. Commit, push the branch to the fork and open a pull request against `microsoft/winget-pkgs`.
   One pull request holds one package version. Follow the repository's pull request template.
6. A GitHub App runs the validation pipeline on the manifest and its installers and reports on
   the pull request. The repository's `doc/Validation.md` and `doc/ValidationFailureGuide.md`
   describe the steps and the failures. Fix a failure in the manifest by changing
   `.goreleaser.yaml` and the next release, never by editing the checksums by hand.
7. After the merge, check on a Windows machine that `winget install OstendorfCloud.gitcd` works
   and that `gitcd version` runs.

Later versions:

- Do the same with the files of the new release, check included. Winget's tooling wants all
  three files, and these carry the checksums of the published archives.
- Or run `wingetcreate update OstendorfCloud.gitcd --version <version> --urls
  "<arm64 zip url>|arm64" "<x64 zip url>|x64"`, which fits once the package is in
  `microsoft/winget-pkgs`: the tool needs as many URLs as the manifest has installers (two) and
  accepts the `<url>|<architecture>` form. It downloads the archives and works the checksums out
  itself. `--submit` and a token of the personal account file the pull request. How
  `wingetcreate` treats a `zip` with a nested portable file is not documented in the pages read
  here and was not run.

## Release pipeline

For maintainers. `release.yaml` runs these in order:

1. `release-me` tags and drafts the release.
2. `scripts/publish-release-assets.sh` builds the archives, the formula and the winget
   manifest in one goreleaser run, which also signs the checksums with cosign. It refuses to go
   on without exactly one non-empty bundle and without the complete manifest set of three files.
   It checks the manifest with `scripts/check-winget-manifest.sh` against the tag and the
   checksums file of the run, and verifies the bundle with the command above, before anything is
   attached. Only then it
   records the formula's sha256 as the `formula-hashes` job output, attaches the files and
   publishes the release. It never contacts `microsoft/winget-pkgs`.
3. The `homebrew` job runs `scripts/publish-homebrew-formula.sh`. It reads the formula back from
   the published release and verifies it against the build: the sha256 must be the recorded one,
   and every line must be part of the generated template
   (`scripts/check-homebrew-formula.sh`). Only then it commits the formula to the tap, with a
   token scoped to the tap alone.
4. The push is skipped when the tap already holds the same file, and refused when the tap holds a
   newer version.
5. The `winget-test` job tests the published manifest on Windows, for every tag. See "Submitting
   to winget".
6. The `winget-submit` job opens the `microsoft/winget-pkgs` pull request for a stable tag, in the
   protected environment `winget-submission`. Both jobs run on the push run only, so a manual run
   does not start them.

### When the signature check fails

The release stays a draft with no assets, and the `release` job is red. The script verified the
bundle against `release.yaml@refs/heads/main`, so a run from another ref, such as the one a
label change on the release pull request starts, signs with a different identity and stops
here. That is intended: such a release would not pass the command readers run.

- Re-run the failed run of the push to `main` with "Re-run failed jobs", not a label run.
- The draft was tagged in a label run when the push run never tagged it. No failed push run
  exists then. Re-run the latest push run on `main`, or push a new commit to `main`.
- Either way a later run of `release-me run` finds the merged pull request still labeled
  `release: tagged` whose release is a draft, and reports its tag again so the asset step
  retries. Read from release-me's `docs/commands.md` (section on `release`) and
  `docs/action.md`. Not run against a real draft.
- A run that resumes the draft signs on the ref it runs on, `refs/heads/main` for a push, so
  the check passes there. A label run does not.
- Nothing was attached, so nothing needs cleaning up.
- A failure with a message about the bundle itself means goreleaser signed nothing usable.
  Read its log, then re-run as above.

### When the push fails

The release is public and has no formula yet, and the run is red.

- When the `release` job succeeded, use "Re-run failed jobs" on that run. Only the `homebrew`
  job runs again, the `release` job keeps its outputs, nothing is rebuilt, and an up to date tap
  changes nothing.
- Never use "Re-run all jobs". `release-me` then finds nothing left to release, `tags` is empty
  and the `homebrew` job is skipped, so the run ends green with no formula.
- The `homebrew` job also runs, and ends red, when the `release` job failed or was cancelled
  after it published. If the tap push failed as well, "Re-run failed jobs" reruns the `release`
  job too. It finds nothing to release, `tags` is empty and the `homebrew` job is skipped, so the
  run ends green with no formula. Use the manual run below in that case.

### After the run is gone

Run the `release` workflow by hand from the default branch ("Run workflow") with the `tag` input
set to the published release. Only the `homebrew` job runs. No job output exists then, so the
formula is verified differently:

- Every line must still be part of the generated template, as above.
- Every sha256 in `gitcd.rb` must equal the matching line of the release's checksums file.

This rests on trust in the release's assets as they are published now. It shows that the formula
agrees with them, not that they are the files the build produced. Use it only when the recorded
hash is not available. The `allow-downgrade` input lets a tag older than the tap's formula
replace it, and is off by default.
