# Worked examples

Three walkthroughs that follow one setup from an empty machine. The
[command reference](commands.md) and the [configuration reference](configuration.md) hold the
full detail behind every step.

## Cloning

Start with the default configuration: the clone root is `~/Code` and the layout is
`{host}/{owner}/{repo}`.

Clone by the bare `host/owner/repo` shorthand. gitcd prints the path it cloned into.

```sh
$ gitcd clone github.com/acme/widget
/home/me/Code/github.com/acme/widget
```

Run the same command again. The target exists with the same remote, so gitcd prints the path and
exits `0` without cloning.

```sh
$ gitcd clone git@github.com:acme/widget.git
/home/me/Code/github.com/acme/widget
```

The two spellings name one remote, so they land on one path. A target that exists with a
different remote fails and names both.

Preview a path without cloning:

```sh
$ gitcd clone --dry-run github.com/acme/other
/home/me/Code/github.com/acme/other
```

Find a clone again by its name, or list everything under the root:

```sh
$ gitcd path widget
/home/me/Code/github.com/acme/widget
$ gitcd list
/home/me/Code/github.com/acme/widget
```

A bare name must match exactly one directory name. `gitcd path` errors when none or several
match, and [`gitcd cd`](commands.md#cd) adds fuzzy matching and a picker.

### A layout per host

A host entry can set its own layout and its preferred protocol for shorthand clones. This
puts GitHub clones one level shallower and clones shorthands over SSH.

```yaml
# ~/.gitcd.yaml
root: ~/Code
hosts:
  github.com:
    layout: "{owner}/{repo}"
    protocol: ssh
```

The [`hosts` reference](configuration.md#hosts) lists every key and what an entry that leaves a
key out keeps.

## One profile per remote

This setup uses one identity for personal repositories and another for work, both on GitHub.

### Describe the identities

Write the profiles and the rules that choose between them in `~/.gitcd.yaml`:

```yaml
hosts:
  github.com:
    aliases: [github-work]
profiles:
  private:
    user.name: Jane Doe
    user.email: jane@example.com
  work:
    user.name: Jane Doe
    user.email: jane@work.example
rules:
  - host: github.com
    profile: private
  - host: github.com
    owner: acme
    profile: work
defaultProfile: private
useConfigOnly: true
```

The most specific matching rule wins, so `acme/*` gets the work profile and every other GitHub
remote gets the private one. The order of the rules in the file does not matter. See
[rule specificity](configuration.md#rule-specificity).

The `github-work` alias is for a second account that needs its own SSH key. An alias in
`~/.ssh/config` selects the key, and gitcd resolves it back to `github.com` before any rule
runs:

```text
# ~/.ssh/config
Host github-work
  HostName github.com
  IdentityFile ~/.ssh/id_ed25519_work
```

```sh
gitcd clone github-work/acme/widget
```

### Hook the profiles into git

`gitcd init` adds one `include.path` line to the global git configuration. It also reports any
identity key that the global configuration sets directly, because such a key would compete with
the profiles.

```sh
gitcd init
```

`gitcd apply` renders one file per profile and the include file that ties them to the rules.

```sh
$ gitcd apply
/home/me/.config/gitcd/includes.gitconfig
/home/me/.config/gitcd/profiles/private.gitconfig
/home/me/.config/gitcd/profiles/work.gitconfig
```

Run `apply` again after every change to `profiles` or `rules`.

### Check the result

Inside a clone, `gitcd profile show` prints the profile the rules expect and the identity git
resolves right now, with the origin of each value:

```sh
$ cd ~/Code/github.com/acme/widget
$ gitcd profile show
remote: git@github.com:acme/widget.git
expected profile: work (rule: host="github.com" owner="acme")
user.email: jane@work.example (a profile applied through gitcd apply)
user.signingkey: (unset)
```

`gitcd doctor` checks every repository under the root. It exits `1` when it finds identity drift,
a repository at the wrong path or a stale managed file, so a script can gate on it.

```sh
gitcd doctor
gitcd doctor --fix
```

### Pin one repository

Pin a profile to a single clone when the rules should not decide. The pin writes the profile's
keys into the repository's local configuration, which beats the include chain.

```sh
gitcd clone --profile work github.com/acme/widget
gitcd profile set work ~/Code/github.com/acme/other
gitcd profile unset ~/Code/github.com/acme/other
```

`profile unset` removes exactly the keys `profile set` wrote.

## Shell integration

A program cannot change the working directory of its parent shell. The snippet that
`gitcd shell-init` prints defines a `gitcd` function that calls the real binary and then changes
directory for `clone`, `path`, `cd` and `worktree`.

Add one line to the startup file of your shell.

```sh
# ~/.zshrc or ~/.bashrc
eval "$(gitcd shell-init zsh)"
```

```sh
# ~/.config/fish/config.fish
gitcd shell-init fish | source
```

```powershell
# PowerShell profile
Invoke-Expression (gitcd shell-init pwsh | Out-String)
```

The argument is `zsh`, `bash`, `fish`, `pwsh` or `powershell`. Open a new shell, then jump
anywhere:

```sh
$ gitcd cd widget
$ pwd
/home/me/Code/github.com/acme/widget
$ gitcd clone github.com/acme/other
$ pwd
/home/me/Code/github.com/acme/other
```

`gitcd clone` leaves you inside the new clone. When a query matches several repositories,
`gitcd cd` opens a numbered picker on stderr. The zsh, fish and PowerShell snippets also
complete the `cd` query with the Tab key.

### Worktrees

Set `worktreeDir` to say where new worktrees go:

```yaml
worktreeDir: .claude/worktrees
```

Then create a worktree for a branch and move into it, and later pick one by a part of its name:

```sh
gitcd worktree add feat/40-search
gitcd worktree menu
```

The wrapper changes directory for `worktree`, also spelled `wt`, the same way as for `cd`.
