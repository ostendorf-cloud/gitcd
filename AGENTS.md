# gitcd

Go CLI that clones repositories into a predictable path layout, applies a git identity
profile per remote, and lets the shell jump to any of them. The baseline rules apply and are
not repeated here.

## Layout

- `cmd/gitcd/`: the entry point, flags and command dispatch only.
- `internal/config/`: loads `~/.gitcd.yaml` or its XDG fallback, unknown keys rejected. It also holds
  the identity profiles, rules and default profile.
- `internal/remote/`: parses a git remote into host, owner, project and repository, host
  aliases resolved.
- `internal/layout/`: renders a path template against a remote and maps a path back to one.
- `internal/git/`: the git CLI wrapper: clone, reading back a clone's own remote, and every
  identity related git config read and write.
- `internal/profile/`: resolves a remote to the profile its rules expect, and inspects a
  repository on disk for the profile it actually carries.
- `internal/gitconfig/`: renders the profile files and the include file `apply` writes. It
  never writes a file itself.
- `internal/status/`: reads one repository's branch, dirty and ahead or behind state out of
  `git status --porcelain=v2 --branch`, an unborn HEAD and a branch with no upstream rendered
  as an explicit state rather than a missing field.
- `internal/gitsync/`: fetches a set of repositories through a bounded pool of workers. It never
  pulls, rebases or merges. Named apart from `sync` so no caller shadows the standard library
  package of that name.
- `internal/doctor/`: detects identity drift, a repository at a path the layout would not
  render, a missing or stale managed file and a global identity key. Detection only. The
  command layer writes.
- `internal/scan/`: the one walk over the configured root every command that takes a
  repository query consumes, stopping at a repository boundary, a `.git` entry, file or
  directory alike, and asking git for the linked worktrees that boundary skips past, those
  under the root and, on request, those in the configured `worktreeDir`.
- `internal/shell/`: the per shell init snippet `shell-init` prints, including the `cd` tab
  completion registered for zsh and fish.
- `apps/landing/`: the landing site, a prerendered Nuxt 4 app in the pnpm workspace at the root.
  Details in `apps/landing/AGENTS.md`.
- `build/landing/`: the `Containerfile` of the site image on the `static-server` base, its
  `static-server.yaml` manifest and `build.env`, the placeholders of the one build.
- `build/docs/`: the `Containerfile` of the docs image `ghcr.io/ostendorf-cloud/gitcd-docs` on
  the same base, its `static-server.yaml` manifest and `build.env`. The footer links come from the
  settings `imprint_url` and `privacy_url`, which have no default.
- `charts/gitcd/`: the Helm chart of both sites, checked with `check:chart-docs`. Details in `charts/AGENTS.md`.
- `docs/`: the user documentation, Markdown in the duxt layout (numbered folders,
  front matter on every page). `docs/de/` holds the German pages with the same names and numbers,
  starting with `1.what-is-gitcd.md` and `2.install.md`. Release operations live in `02.guides/4.releases.md`.
  A change to a page changes both languages. `docs/concepts/` stays in `docs/` and is not part
  of the built docs.
- `apps/docs/`: the duxt app that builds `docs/` to a static export for
  `docs.gitcd.dev`, a member of the pnpm workspace, shipped as the image
  `gitcd-docs` (`build/docs/`). Not deployed yet, see
  `decisions/0010-gitcd-dev-with-its-own-legal-pages.md` and
  `decisions/0009-docs-on-their-own-host-with-duxt.md`.
- `decisions/`: the decision records of this repository, `NNNN-<slug>.md`.
- `hooks/git/`: the git hooks `task setup` activates through `core.hooksPath`. `commit-msg` is a thin
  Python wrapper around `scripts/commit_msg.py`.
- `tests/`: the unit tests of the Python scripts, run by `check:scripts-test`, the test that
  `apps/docs` bundles every icon `docs/` names, and `test_docs_languages.py`, which fails when
  `docs/` or `docs/de/` has a page the other lacks.
- `scripts/`: CI glue specific to this repository's own workflows, such as attaching and
  publishing release assets after `release.yaml` drafts a release, pushing the Homebrew
  formula to the tap once the release is public, and checking the generated winget manifest.

Whether a linked worktree counts as one of the repositories a command reports is a single,
stated rule, not a separate choice per command: `cmd/gitcd/repos.go`'s `scanRepositories` doc
comment names it. `list` hides a worktree unless `--worktrees` is given. `cd`, `path` and
`open` resolve a query to one just as readily as to its main checkout. `status` gives one its
own row, since its branch and dirty state are its own. `sync` and `doctor` skip one, since it
shares its main checkout's remote and git configuration and checking or fetching it again
would only repeat that pass. `scan.Walk` keeps a worktree under the root, and with
`scan.WithOutsideWorktrees` also one outside it that lies in the repository's `worktreeDir` and
still exists. `scanRepositories` passes the option for every caller that includes worktrees,
and `repoName` names such a worktree by its absolute path. `worktree` asks git for one
repository's worktrees directly, so it finds every one, wherever it lies.

## Commands

```sh
task setup           # mise install, and git config core.hooksPath hooks/git
task check           # every check, in parallel
task --list          # one target per check: check:*, plus build and the helpers
task run -- clone github.com/acme/widget   # run the CLI from source
task install:web     # the packages of the site, from pnpm-lock.yaml
task dev             # the site with reload on 127.0.0.1:3000
task image:landing      # the site image as gitcd-landing:local, needs a container engine
task image:docs      # the docs image as gitcd-docs:local, needs a container engine
```

- One task target per check, named `check:<name>`, and one CI job per target. `check` lists them
  all as `deps`, so they run in parallel, and holds no command of its own. CI calls the small
  targets, never `check`. Four targets stay outside it: `check:formula-audit`,
  `check:landing-image-smoke`, `check:docs-image-smoke`, `check:chart-install`. See
  `apps/landing/AGENTS.md`.
- Two checks that share an output directory must not clean it in parallel. `check:formula` and
  `check:winget` both read the snapshot build in `dist/`, so both depend on the internal task
  `release:snapshot`, which runs goreleaser once.
  `release:snapshot` recreates `dist/` while the other checks run, so every check that walks the
  tree skips it: `go.mod` (`ignore`), the paths of `check:go-fmt`, `.markdownlint-cli2.jsonc` and
  `.yamllint.yaml`. A new check that walks the tree has to skip it too.
- Python 3.15 and ruff come from `mise.toml` and serve the scripts in `scripts/*.py`, their tests
  in `tests/` and the commit hook. `ruff.toml` holds the configuration.
- Five checks cover the scripts and the commits: `check:scripts-lint` (`ruff check` and
  `ruff format --check`), `check:scripts-test` (`unittest` over `tests/`), `check:commit-subjects`
  and `check:commit-signoff` (a range of commits, `BASE` and `HEAD` default to `origin/main` and
  `HEAD`) and `check:commit-signatures` (asks GitHub whether it verified every commit of a pull
  request, and does nothing outside one).
- Two checks cover the docs app: `check:docs-build` (the static export holds its pages,
  redirects, sitemaps, search and `llms.txt` entries, and passes the Chromium tests) and
  `check:docs-report` (`duxt report` has no error and no warning, through
  `apps/docs/scripts/check-report.mjs`, since `duxt report` exits 0 on a warning). Both read the one
  build of `build:docs`. `check:docs-image-smoke` (`scripts/smoke_test_docs_image.py`) starts
  the docs image and asserts what it serves. The Chromium tests of the docs live in
  `apps/landing/e2e-docs/` with `apps/landing/playwright.docs.config.ts`, because they use the
  Playwright installation of the landing app.
- `scripts/site_build.py` builds and verifies both the site and the docs, each with the
  placeholders of `build/<name>/build.env`.
- Six checks cover the site: `check:landing-lint`, `check:landing-typecheck`, `check:landing-test`,
  `check:landing-i18n`, `check:landing-build` and `check:landing-e2e`. `check:dockerfile-lint` lints
  `build/landing/Containerfile` and `build/docs/Containerfile`. The Go checks do not see the site:
  it holds no Go.
- Two checks cover the English text: `check:spelling` (`scripts/check_spelling.py`, American
  spelling, `spelling-ok: <reason>` exempts a line) and `check:wording`
  (`scripts/check_wording.py`, patterns of generated prose in Markdown and locale files,
  `wording-ok: <reason>` exempts a line). Both come unchanged from the shared scripts except for
  `EXEMPT_PATHS`.
- Supported systems: Linux, macOS and Windows. The `test` job in `checks.yaml` runs
  `task check:go-test` on all three. Every other job runs on Linux only.
- Two license checks, both in `check`:
  - `check:license-headers` runs `addlicense -check` over every `.go`, `.sh` and `.py` file, the generated
    `internal/config/gitkeys.go` included, since its generator writes the header. It catches a
    missing or malformed header. It cannot catch a header that names another license.
  - `check:license-spdx` runs `scripts/check-license-spdx.sh` over the same files. It compares
    every SPDX identifier line in each file's first 10 lines with the license `LICENSE` holds,
    so a wrong or contradicting identifier or a swapped `LICENSE` fails, and so does a tree
    with no covered file. It also covers `hooks/git/commit-msg` by its path: addlicense cannot
    check a file without an extension. It cannot catch a missing header, `check:license-headers`
    does that, and it reads only the first 10 lines. It knows Apache-2.0, Elastic-2.0 and MIT.
    Another `LICENSE` fails it until the script learns the new one.

## Constraints

- Standard library plus `gopkg.in/yaml.v3`, the parser `release-me` already uses. Every other
  dependency needs a reason in the pull request.
- No CLI framework. `flag` and hand written dispatch, as in `release-me`.
- A command writes nothing but its result to stdout. Everything else, including every log
  line, goes to stderr. `clone`, `path`, `cd` and `worktree` print the resolved path on stdout,
  so a shell function can wrap them.
- Every command that writes supports `--dry-run`.
- Tests: table driven, git repositories generated under a temporary directory, `HOME`,
  `GIT_CONFIG_GLOBAL` and `GIT_CONFIG_NOSYSTEM=1` controlled, the git identity variables
  (`GIT_AUTHOR_*`, `GIT_COMMITTER_*`, `EMAIL`, `GIT_CONFIG_COUNT`, `GIT_CONFIG_PARAMETERS`)
  unset, no network. A test sets the home directory through `internal/testenv.SetHome`, which
  also unsets them, never `t.Setenv("HOME", ...)` alone: Windows reads `USERPROFILE`. Test
  paths must be absolute on Windows too, and a test asserting Unix permission bits or a symlink
  skips on Windows with a reason.
- Errors wrap with `%w` and name the component.
- Logging through `log/slog`, configured in `main`, quiet by default, `--verbose` for debug.
- gosec skips G204, G304, G703 and every `_test.go` file. The reasons are in `.golangci.yaml`.
- Secrets never reach a log line or an error message gitcd constructs itself.
- License header first in every `.go` file, a blank line, then the package comment where one
  exists:

```text
// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0
```

## Deviations

- The required `site-*` jobs retain their names and call `check:landing-*`. The shared chart adds `chart-docs`.
- The landing app renders the imprint and privacy pages from UI blocks with deployment settings.

- The CI job keys and names of `checks.yaml` do not follow the check names. The ruleset `main` in the
  infrastructure repository requires them by name (`fmt`, `golangci`, `shelltest`, `test (...)` and
  the others), so a rename would leave a required context that never reports. Each job runs
  `task check:<name>`, and the new jobs `commit-subjects`, `commit-signoff`, `commit-signatures`,
  `scripts-lint`, `scripts-test`, `spelling` and `wording` sit next to
  them. Changing the required list, and renaming the jobs with it, is a task in the infrastructure
  repository. The `signoff` job of `dco.yaml` and the
  `license` job stay until then.
- The `license`, `renovate-config` and `signoff` jobs carry the names of the ruleset (`license / License
  headers`, `renovate-config / Renovate configuration is valid`, `signoff / Every commit carries a DCO
  sign-off`) although they are plain jobs: the shared reusable workflows they once called are gone.
  `license` runs `task check:license-headers`, `signoff` in `dco.yaml` runs `task check:commit-signoff`.
  `renovate-config` has no local Task target. It runs Renovate's validator through npm, pinned in
  the job, and needs the network for the shared preset. This repository has no workflow that runs
  Renovate itself, so the old `renovate.yaml`, which called a reusable workflow, is removed.
- `.goreleaser.yaml` uses the deprecated `brews` key, a formula instead of a cask, so
  `goreleaser check` exits 2. `task check:goreleaser` accepts that exit only when the `brews`
  notice is the sole deprecation. Facts and the revisit trigger: `decisions/0003-homebrew-formula-not-cask.md`.
  The release verifies the generated formula against a skeleton stored in
  `scripts/check-homebrew-formula.sh`. `task check:formula` runs that check on a snapshot build,
  so a change to the `brews` entry fails there until the skeleton is updated with it. The
  skeleton has no `version` line: goreleaser always writes one and Homebrew's audit flags it as
  redundant, so `scripts/strip-formula-version.sh` removes it right after the build, in
  `publish-release-assets.sh` before the formula is hashed and in `task check:formula`. It
  refuses unless the URLs carry the same version. Only a plain `vMAJOR.MINOR.PATCH` tag is
  stripped: the formula of a pre-release keeps its version line as rendered and is never
  pushed, the homebrew job skips it.
- `task check:formula-audit` and the `formula-audit` job in `checks.yaml` run `brew audit
  --strict` and `brew style` on that snapshot formula through `scripts/audit-formula.sh`, in a
  scratch tap, on Linux and macOS runners. It needs Homebrew, so it is CI only and not part of
  `check`, like the tap repository's own formula lint.
- The `winget` entry of `.goreleaser.yaml` only renders the manifest (`skip_upload: true`). Its
  `repository` block is required by goreleaser and never contacted. The `winget-test` and
  `winget-submit` jobs of `release.yaml` test and submit it, the only token for
  `microsoft/winget-pkgs` sits in the environment `winget-submission` (`docs/02.guides/4.releases.md`,
  ADR 0007). The release verifies the generated files against skeletons stored in
  `scripts/check-winget-manifest.sh`, with the tag and the checksums file of its own run, before
  it attaches anything. `task check:winget` runs that check on a snapshot build, so a change to
  the entry fails there until the skeletons are updated with it. The check accepts the two
  installer entries in either order, since goreleaser's order follows the parallel archive builds.
- yamllint's line-length limit is 140, not the default 120. The license `find` command in
  `checks.yaml`, two lines of `release.yaml` and two shell lines of `Taskfile.yaml` run past
  120. Most of the organization's repositories already run at 140.
- `scripts/publish-release-assets.sh` is adapted from release-me's script of the same name and
  stays in this repository instead of the shared scripts repository: a release path must not
  fetch a script from another repository at release time, where a failure burns a version
  number permanently. Keep it in step with release-me's copy. A third consumer moves it to the
  shared repository. This copy differs on purpose: it also uploads the Homebrew formula and
  the three winget manifest files goreleaser renders, refuses an incomplete manifest set,
  verifies the cosign bundle of the checksums against the identity of `release.yaml` on `main`
  before it uploads anything (`decisions/0004-keyless-signing.md`), and hands each tag's formula
  sha256 to the `homebrew` job as the `formula-hashes` step output. release-me's copy does none
  of these, so a port in either direction must keep or drop those parts deliberately.
- Two deviations from the `go` skill, kept so the output stays unchanged. Logging uses slog's
  text handler on stderr, not JSON, because gitcd is an interactive CLI whose stderr a person
  reads. `version` and `--version` print `gitcd <version> (commit <c>, built <d>)`, one line on
  stdout, exit 0, where the skill's reference names only the commit.
