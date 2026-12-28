# Contributing

Thank you for considering a contribution to GitCD.

## Set up

```sh
task setup   # mise install, the pinned toolchain, and git config core.hooksPath hooks/git
```

`task setup` also points git at the commit hook in `hooks/git`. The hook runs
`scripts/commit_msg.py` and rejects a commit message that breaks the commit rules below. It needs
`python3` on the path, which mise installs.

## Development

[Build GitCD from source](docs/02.guides/3.contributing.md).

```sh
task --list                                  # one target per check, and the build tasks
task build                                   # bin/gitcd
task run -- clone --dry-run github.com/acme/widget
```

- Supported systems are Linux, macOS and Windows. CI runs the Go tests on all three. Every other
  check runs on Linux only.
- GitCD runs `git` for every command that touches a repository, so the tests generate their
  repositories under a temporary directory and need no network.
- Standard library plus `gopkg.in/yaml.v3`. A new dependency needs a reason in the pull request.

### The site

The landing site is a Nuxt app in `apps/landing`, in a pnpm workspace at the root. It is not part of
the CLI.

```sh
task install:web   # the packages, from pnpm-lock.yaml
task dev           # the site with reload on http://127.0.0.1:3000
```

`apps/landing/AGENTS.md` names the settings and the screenshot task.
The landing page hosts the legal pages for both sites. The chart in `charts/gitcd` supplies the
operator data. See [NOTICE](NOTICE) for the legal texts.

## Checks

```sh
task check
```

`task check` runs every check in parallel. Each check is its own task named `check:<name>`, and
`task --list` shows them. CI runs one job per check. Four checks stay out of `task check`
because they need Homebrew or a container engine: `check:formula-audit`,
`check:landing-image-smoke`, `check:docs-image-smoke` and `check:chart-install`. CI runs them.

Run one check alone while you work, for example `task check:go-test` or
`task check:scripts-lint`.

## Commits and pull requests

- The subject is a Conventional Commit: `feat(scope): what changed`. The types are `feat`, `fix`,
  `docs`, `test`, `refactor`, `perf`, `build`, `ci`, `chore` and `revert`.
- Every commit carries a `Signed-off-by` trailer, see below, and is signed.
- A pull request is merged by squash, so its title becomes the commit on `main`.

`task check:commit-subjects` and `task check:commit-signoff` check the commits of your branch
against `origin/main`. `check:commit-signatures` asks GitHub whether it verified every commit of
a pull request, and does nothing outside one.

## Developer Certificate of Origin

Every commit needs a `Signed-off-by` trailer. Add it with:

```sh
git commit -s
```

The trailer certifies the Developer Certificate of Origin, version 1.1:
<https://developercertificate.org>. You wrote the change, or have the right to submit it under
this project's license, Apache-2.0.

A commit without the trailer fails the `dco` and `commit-signoff` checks. Amend the most recent
commit with `git commit --amend --signoff`, or several with
`git rebase --signoff <base branch>`, then push with `--force-with-lease`. Merge commits and
commits authored by a bot are exempt.

## License headers

Every `.go`, `.sh` and `.py` file carries the Apache-2.0 header, first in the file. A `.sh` and a
`.py` file write it with `#` comments after the shebang line, if there is one. A `.go` file writes
it like this:

```text
// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0
```

`hooks/git/commit-msg` has no extension, so `addlicense` cannot check it. `check:license-spdx`
covers it by its path, and it must carry the same header.
