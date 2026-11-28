// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

// Package scan walks the configured clone root into the repository values
// "list", "doctor" and "status" consume. A directory carrying a ".git"
// entry, file or directory alike, is a repository boundary: scan reports it
// and does not descend any further, so a linked worktree, whose own ".git"
// is a file pointing back at its main checkout, is never mistaken for a
// nested repository to walk into, the same rule that also keeps a
// submodule from being reported twice. That boundary rule also means the
// walk itself can never see a linked worktree that lives inside its own
// repository's working tree, such as this organisation's own
// "<repo>/.claude/worktrees/<branch>" convention: once a repository
// boundary is found, scan asks git itself which worktrees it has
// registered for it, rather than looking any further inside a path the
// boundary rule always skips past. Only a worktree under root is reported
// that way, unless WithOutsideWorktrees is given: it also reports one
// outside root that lies in the repository's configured worktree
// directory.
package scan

import (
	"context"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"

	"github.com/ostendorf-cloud/gitcd/internal/config"
	"github.com/ostendorf-cloud/gitcd/internal/git"
	"github.com/ostendorf-cloud/gitcd/internal/profile"
)

// Result is one repository boundary Walk found under root, inspected
// against cfg. Err is set, with Repo carrying only Path and IsWorktree,
// when profile.Inspect could not resolve the repository, most commonly
// because it carries no "remote.origin.url" at all: Walk still reports it
// rather than dropping it silently, so a caller can decide whether to skip
// it or fail. Its linked worktrees are discovered and reported all the
// same.
type Result struct {
	Repo profile.Repo
	Err  error
}

// Option changes what Walk reports.
type Option func(*options)

type options struct {
	outsideWorktrees bool
}

// WithOutsideWorktrees makes Walk also report a linked worktree that lies
// outside root, provided git has it registered for a repository under
// root, git does not list it as prunable, its directory exists and it lies
// under the directory cfg.WorktreeDir resolves to for that repository:
// where "gitcd worktree add" puts one, and nowhere else. Without
// cfg.WorktreeDir, or with one that resolves to a directory inside root, it
// changes nothing: a worktree inside root is reported either way.
func WithOutsideWorktrees() Option {
	return func(o *options) { o.outsideWorktrees = true }
}

// Walk walks root for every repository boundary under it and reports one
// Result per match, in the deterministic lexical order filepath.WalkDir
// already visits directories in. managedDir is profile.Inspect's own
// "gitcd apply" managed directory, passed through unchanged. A root that
// does not exist yet yields no results and no error: a clone root nothing
// has ever been cloned into is not a failure.
func Walk(ctx context.Context, root string, cfg config.Config, managedDir string, opts ...Option) ([]Result, error) {
	var o options
	for _, opt := range opts {
		opt(&o)
	}

	if _, err := os.Stat(root); err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, fmt.Errorf("scan: stat %s: %w", root, err)
	}

	// git reports a worktree's own path resolved through any symlink,
	// while filepath.WalkDir never resolves one in root itself: root is
	// resolved once here purely to recognise a path git reports as lying
	// under root, never to change a Result's own Path, which always stays
	// expressed against root exactly as given.
	resolvedRoot := root
	if resolved, err := filepath.EvalSymlinks(root); err == nil {
		resolvedRoot = resolved
	}

	var results []Result
	seen := make(map[string]bool)
	err := filepath.WalkDir(root, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return fmt.Errorf("scan: walk %s: %w", path, err)
		}
		if !d.IsDir() {
			return nil
		}
		if d.Name() == ".git" {
			// Never descend into a ".git" directory's own contents: it is
			// never itself a repository boundary one level further down.
			return filepath.SkipDir
		}
		if path == root {
			return nil
		}
		if !git.IsRepository(path) {
			return nil
		}

		if err := inspectBoundary(ctx, path, root, resolvedRoot, cfg, managedDir, o, &results, seen); err != nil {
			return err
		}
		// This path is a repository boundary: whatever it holds beneath
		// it, a linked worktree's private metadata, a submodule or a
		// nested checkout, is never a second, separate match.
		return filepath.SkipDir
	})
	if err != nil {
		return nil, err
	}
	return results, nil
}

// inspectBoundary inspects the repository boundary at path, appending its
// Result to results unless path was already reported. When path is a
// repository's main checkout, rather than a linked worktree itself, it
// also asks git which worktrees it has registered for that repository and
// recurses into every one of them that sits under root and was not
// already seen, so a linked worktree nested inside its own repository's
// working tree is still reported even though filepath.WalkDir's own
// boundary rule, applied by the caller, never looks inside path to find
// it. seen is shared across the whole walk, keyed by path, so a sibling
// worktree WalkDir also visits independently is never reported twice.
// resolvedRoot is root with any symlink resolved, matching the form git
// itself reports a worktree's path in, used only to recognise which
// worktree sits under root; every path actually inspected and stored
// stays expressed against root exactly as given. With outsideWorktrees set,
// a registered worktree that is not under root is reported too when it
// lies under path's resolved worktree directory: see WithOutsideWorktrees.
func inspectBoundary(ctx context.Context, path, root, resolvedRoot string, cfg config.Config, managedDir string, o options, results *[]Result, seen map[string]bool) error {
	if seen[path] {
		return nil
	}
	seen[path] = true

	repo, inspectErr := profile.Inspect(ctx, path, cfg, managedDir)
	if inspectErr != nil {
		// An uninspectable repository, most commonly one with no remote,
		// still has linked worktrees git knows about, so they are looked
		// for all the same. Inspect returns no Repo on failure, so the
		// worktree flag is read from git directly, letting a caller keep
		// filtering a linked worktree out the way it does for an
		// inspectable one.
		repo = profile.Repo{Path: path, IsWorktree: isLinkedWorktree(ctx, path)}
		*results = append(*results, Result{Repo: repo, Err: inspectErr})
	} else {
		*results = append(*results, Result{Repo: repo})
	}

	if repo.IsWorktree {
		// A linked worktree shares its main checkout's registry: asking
		// it again for the same list would only repeat work already done
		// from the main checkout, found either earlier or later in this
		// same walk.
		return nil
	}

	worktrees, err := git.ListWorktrees(ctx, path)
	if err != nil {
		if inspectErr != nil {
			// The repository is already reported with its own error: a
			// registry git cannot list adds nothing to fail the walk for.
			return nil
		}
		return fmt.Errorf("scan: list the worktrees of %s: %w", path, err)
	}

	var worktreeDir, resolvedWorktreeDir string
	if o.outsideWorktrees {
		worktreeDir, err = config.ResolveWorktreeDir(cfg.WorktreeDir, path)
		if err != nil {
			return fmt.Errorf("scan: resolve worktreeDir for %s: %w", path, err)
		}
		resolvedWorktreeDir = worktreeDir
		if resolved, err := filepath.EvalSymlinks(worktreeDir); worktreeDir != "" && err == nil {
			resolvedWorktreeDir = resolved
		}
	}
	for _, worktree := range worktrees {
		candidate, ok := relocateUnderRoot(filepath.Clean(worktree.Path), root, resolvedRoot)
		if !ok && worktreeDir != "" && !worktree.Prunable {
			candidate, ok = relocateUnderDir(filepath.Clean(worktree.Path), worktreeDir, resolvedWorktreeDir)
			if ok {
				// Git never lists a locked worktree as prunable, even once
				// its directory is gone, so look for the directory here.
				if _, err := os.Stat(candidate); err != nil {
					ok = false
				}
			}
		}
		if !ok || candidate == path || seen[candidate] {
			continue
		}
		if err := inspectBoundary(ctx, candidate, root, resolvedRoot, cfg, managedDir, o, results, seen); err != nil {
			return err
		}
	}
	return nil
}

// isLinkedWorktree reports whether path is a linked worktree, the same
// test profile.Inspect applies: its git directory differs from the
// common one. A path git cannot answer for reads as not a worktree.
func isLinkedWorktree(ctx context.Context, path string) bool {
	gitDir, err := git.Dir(ctx, path)
	if err != nil {
		return false
	}
	commonDir, err := git.CommonDir(ctx, path)
	if err != nil {
		return false
	}
	return gitDir != commonDir
}

// relocateUnderDir is relocateUnderRoot for a worktree directory: it reports
// whether worktree, a path git reported with any symlink resolved, lies
// strictly below resolvedDir, dir with any symlink resolved, and returns it
// rejoined onto dir as configured. dir itself is not a worktree.
func relocateUnderDir(worktree, dir, resolvedDir string) (path string, ok bool) {
	rel, err := filepath.Rel(resolvedDir, worktree)
	if err != nil || rel == "." || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		return "", false
	}
	return filepath.Join(dir, rel), true
}

// relocateUnderRoot reports whether worktree, a path git reported with any
// symlink in root already resolved, lies under resolvedRoot, and, when it
// does, returns it rejoined onto root exactly as given: the same literal
// form every other Result's Path already carries, since root's own callers
// configure and compare it unresolved.
func relocateUnderRoot(worktree, root, resolvedRoot string) (path string, ok bool) {
	rel, err := filepath.Rel(resolvedRoot, worktree)
	if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		return "", false
	}
	if rel == "." {
		return root, true
	}
	return filepath.Join(root, rel), true
}
