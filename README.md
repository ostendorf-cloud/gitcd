<!-- markdownlint-disable MD013 MD033 MD036 MD041 -->
<div align="center">

# <picture><source media="(prefers-color-scheme: dark)" srcset=".github/assets/wordmark-dark.svg">![gitcd](.github/assets/wordmark.svg)</picture>

**Clones repositories into a predictable path layout, applies a git identity per remote and jumps to any of them from the shell**

[![Release](https://img.shields.io/github/v/release/ostendorf-cloud/gitcd?style=flat-square&labelColor=24292f&color=00656e)](https://github.com/ostendorf-cloud/gitcd/releases/latest)
[![License](https://img.shields.io/badge/license-Apache--2.0-00656e?style=flat-square&labelColor=24292f)](LICENSE)
[![CI](https://img.shields.io/github/actions/workflow/status/ostendorf-cloud/gitcd/checks.yaml?label=CI&style=flat-square&labelColor=24292f)](https://github.com/ostendorf-cloud/gitcd/actions/workflows/checks.yaml)
[![Scorecard](https://img.shields.io/ossf-scorecard/github.com/ostendorf-cloud/gitcd?label=scorecard&style=flat-square&labelColor=24292f&color=00656e)](https://scorecard.dev/viewer/?uri=github.com/ostendorf-cloud/gitcd)

**[gitcd.dev](https://gitcd.dev)** · **[📚 Documentation](https://docs.gitcd.dev)** · **[🤝 Contributing](CONTRIBUTING.md)** · **[🔒 Security](SECURITY.md)**

</div>

<!-- markdownlint-enable MD013 MD033 MD036 MD041 -->
---

## ✨ What it is

gitcd is a command line tool for Linux, macOS and Windows. It keeps every clone under one root, at a
path rendered from a template, `~/Code/github.com/owner/repo` by default.

- `clone` puts a remote at that path and does nothing when it is already there. It accepts an SSH
  URL, an HTTPS URL, the scp style `git@host:owner/repo.git`, the Azure DevOps `_git` form and the
  bare `host/owner/repo` shorthand.
- `cd`, `path` and `open` resolve a partial repository name to its path. A shell function turns that
  into a `cd`.
- A profile names a git identity, `user.name`, `user.email` and a signing key. Rules pick the
  profile per remote, `apply` writes it into generated git configuration and `doctor` reports drift
  from it.
- `list`, `status` and `sync` work on every repository under the root, and `adopt` moves an existing
  clone into the layout.

If you only want the layout, `ghq` does that and has no configuration to learn. If one directory per
identity is enough for you, plain `git clone` with an `includeIf "gitdir:"` block in `~/.gitconfig`
covers the identity part without a tool. gitcd pays off when the identity depends on the remote, not
on the directory, or when you want the layout, the identity and the shell jump from one configuration.

gitcd opens no network connections of its own. It collects no telemetry and never checks for updates.
With `clone` and `sync`, Git contacts your remotes. `open` opens the page in your browser.

## 📦 Install

```sh
brew install ostendorf-cloud/tap/gitcd      # macOS and Linux
winget install OstendorfCloud.gitcd         # Windows, not available yet
```

A release archive, a signature check and a build from source are in
[the install page](https://docs.gitcd.dev/getting-started/install). gitcd runs `git`
for every command that touches a repository.

## 🚀 Quick start

```sh
eval "$(gitcd shell-init zsh)"     # once, in ~/.zshrc. bash, fish and pwsh work too
gitcd clone github.com/acme/widget # clones into ~/Code/github.com/acme/widget and moves there
gitcd cd widget                    # from anywhere, by a partial name
gitcd status                       # branch, dirty and ahead or behind state of every clone
```

## 📚 Documentation

- [Install](https://docs.gitcd.dev/getting-started/install): every way to install,
  and how to verify a download.
- [Worked examples](https://docs.gitcd.dev/guides/examples): cloning, one identity per
  remote and the shell integration.
- [Commands](https://docs.gitcd.dev/reference/commands): flags, exit codes and examples
  of every command.
- [Configuration](https://docs.gitcd.dev/reference/configuration): every key of `~/.gitcd.yaml`.

## 🔏 Verify the site images and chart

Version 0.3.0 is unsigned. Starting with 0.3.1, use Docker Buildx to resolve each version
tag to its digest and Cosign to verify the signature. For another release, change
`version` below. The certificate identity includes the leading `v` of the Git tag.

```sh
version=0.3.1
identity="https://github.com/ostendorf-cloud/gitcd/.github/workflows/publish.yaml@refs/tags/v${version}"
issuer=https://token.actions.githubusercontent.com

repo=ghcr.io/ostendorf-cloud/gitcd-landing
digest=$(docker buildx imagetools inspect "$repo:$version" | awk '/^Digest:/ {print $2}')
cosign verify --certificate-identity "$identity" --certificate-oidc-issuer "$issuer" "$repo@$digest"

repo=ghcr.io/ostendorf-cloud/gitcd-docs
digest=$(docker buildx imagetools inspect "$repo:$version" | awk '/^Digest:/ {print $2}')
cosign verify --certificate-identity "$identity" --certificate-oidc-issuer "$issuer" "$repo@$digest"

repo=ghcr.io/ostendorf-cloud/charts/gitcd
digest=$(docker buildx imagetools inspect "$repo:$version" | awk '/^Digest:/ {print $2}')
cosign verify --certificate-identity "$identity" --certificate-oidc-issuer "$issuer" "$repo@$digest"
```

## 🤝 Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) covers setting up the repository, the checks and the commit
rules. To report a vulnerability, see [SECURITY.md](SECURITY.md).

## 📄 License

Apache-2.0. See [LICENSE](LICENSE).
The legal texts are excluded. See [NOTICE](NOTICE).
