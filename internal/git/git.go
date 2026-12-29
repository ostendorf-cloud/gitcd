// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

// Package git wraps the git CLI for the operations gitcd needs: clone, and
// reading back the remote a clone already on disk carries. It shells out
// rather than linking a git implementation, the same choice release-me
// makes for the operations the git CLI already covers well.
package git

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	"github.com/ostendorf-cloud/gitcd/internal/remote"
)

// Clone runs "git clone" from remoteURL into dest, creating dest's parent
// directories first. Git writes its own clone progress to stderr, which
// Clone streams to progress as the clone runs, rather than buffering it
// until the clone finishes, so a slow clone of a large repository shows
// activity instead of looking hung. Clone's own stdout stays empty, so a
// caller that prints the destination path there is never interleaved with
// git's progress output. On failure, the progress already streamed to
// progress is also folded into the returned error.
//
// When remoteURL carries a credential, git's output is neither streamed to
// progress nor folded into the error: gitcd cannot redact what git prints
// as it passes, and git may repeat part of the credential outside any URL.
func Clone(ctx context.Context, remoteURL, dest string, progress io.Writer) error {
	return CloneWithConfig(ctx, remoteURL, dest, nil, progress)
}

// CloneWithConfig is Clone, pinning every entry of config through "git
// clone -c key=value" before the remote is even fetched: the mechanism
// "gitcd clone --profile" uses to apply an identity at clone time, rather
// than relying on the includeIf chain "gitcd apply" renders.
func CloneWithConfig(ctx context.Context, remoteURL, dest string, config map[string]string, progress io.Writer) error {
	if err := os.MkdirAll(filepath.Dir(dest), 0o755); err != nil { //nolint:gosec // a repository's parent directories and the config directory are ordinary user directories, 0755 as git and mkdir create them
		return fmt.Errorf("git: create %s: %w", filepath.Dir(dest), err)
	}

	args := []string{"clone"}
	for _, key := range sortedConfigPairs(config) {
		args = append(args, "-c", key+"="+config[key])
	}
	args = append(args, "--", remoteURL, dest)

	var captured bytes.Buffer
	cmd := exec.CommandContext(ctx, "git", args...)
	cmd.Stderr = io.MultiWriter(progress, &captured)
	// The remote, a pair pinned with "-c", or a rewrite rule in the
	// configuration git reads anywhere may carry the credential.
	withhold := carriesCredential(remoteURL) || configuredURLsCarryCredential(gitIn(ctx, "")) ||
		configPairsCarryCredential(config)
	if withhold {
		// git's own output is not streamed either: it cannot be
		// redacted as it passes, and may repeat part of the credential.
		cmd.Stderr = &captured
	}
	if err := cmd.Run(); err != nil {
		return fmt.Errorf(
			"git: clone %s into %s: %w: %s",
			remote.RedactRemote(remoteURL), dest, err, foldOutput(captured.String(), withhold),
		)
	}
	return nil
}

// RemoteURL reads the "origin" remote of the repository at path, exactly as
// it is stored. It reads "remote.origin.url" through "git config" rather
// than "git remote get-url", which expands any configured
// "url.<base>.insteadOf" rewrite; gitcd compares this value against a
// remote it itself parsed, and a rewritten form, a corporate mirror for
// instance, is not something remote.Parse necessarily understands.
func RemoteURL(ctx context.Context, path string) (string, error) {
	cmd := exec.CommandContext(ctx, "git", "-C", path, "config", "--get", "remote.origin.url")
	out, err := cmd.Output()
	if err != nil {
		return "", fmt.Errorf("git: read the origin remote of %s: %w", path, foldStderr(err))
	}
	return strings.TrimSpace(string(out)), nil
}

// LocalFetchURL returns the first local origin URL, which Git uses for
// fetch. Read the stored value before insteadOf rewrites, as in RemoteURL.
func LocalFetchURL(ctx context.Context, path string) (string, error) {
	cmd := exec.CommandContext(ctx, "git", "-C", path, "config", "--local", "--null", "--get-all", "remote.origin.url")
	out, err := cmd.Output()
	if err != nil {
		return "", fmt.Errorf("git: read local origin of %s: %w", path, err)
	}
	first, _, _ := bytes.Cut(out, []byte{0})
	return string(first), nil
}

// IsRepository reports whether path holds a ".git" entry, a directory for
// an ordinary clone or a file for a linked worktree.
func IsRepository(path string) bool {
	_, err := os.Stat(filepath.Join(path, ".git"))
	return err == nil
}

// IsBareRepository reports whether path is itself a bare repository: no
// ".git" entry of its own, path holding git's administrative files
// ("HEAD", "objects", "refs") directly, exactly what IsRepository does
// not expect. It is meant to be called only once IsRepository has
// already reported false, to tell that case apart from a path that is
// not a git repository at all: asking git to inspect a directory that
// is neither exits non-zero too, read the same as "no" here.
func IsBareRepository(ctx context.Context, path string) bool {
	cmd := exec.CommandContext(ctx, "git", "-C", path, "rev-parse", "--is-bare-repository")
	out, err := cmd.Output()
	return err == nil && strings.TrimSpace(string(out)) == "true"
}

// Worktrees returns the absolute path of every worktree git has registered
// for the repository at path, path's own main checkout first and then every
// linked worktree, in the order git itself reports them: git's own registry
// is authoritative for this, and reading it back costs one subprocess call
// per repository rather than a directory walk that would have to look
// inside a path a repository boundary rule otherwise always skips past,
// such as a linked worktree nested inside its own repository's working
// tree. A caller refusing to move a repository that still has a linked
// worktree, or that is one itself, reads the same list to tell those apart
// from an ordinary clone with no worktree of its own. It is the paths of
// ListWorktrees, the one parser of that output.
func Worktrees(ctx context.Context, path string) ([]string, error) {
	list, err := ListWorktrees(ctx, path)
	if err != nil {
		return nil, err
	}

	paths := make([]string, 0, len(list))
	for _, w := range list {
		paths = append(paths, w.Path)
	}
	return paths, nil
}
