// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

package main

import (
	"context"
	"log/slog"
	"path/filepath"
	"sort"
	"strings"

	"github.com/ostendorf-cloud/gitcd/internal/config"
	"github.com/ostendorf-cloud/gitcd/internal/scan"
)

// scanRepositories walks cfg.Root through internal/scan, the one walk
// every command that needs the repositories under root uses, and applies
// this command's own answer to the one question every one of them must
// otherwise decide separately: whether a linked worktree, reported by
// scan.Walk as a repository boundary in its own right, counts as one of
// the repositories this call reports back. A Result scan.Walk could not
// inspect, most commonly one with no configured remote, is never dropped
// here: the rule below applies to it exactly as to an inspectable one,
// since scan.Walk still discovers its linked worktrees and marks each
// IsWorktree; keepInspectable is where a caller that cannot act on an
// uninspectable repository drops it instead. The rule has no exception
// for an uninspectable repository.
//
// The rule this package applies, by command, stated once here rather than
// answered separately by each caller:
//
//   - "list" passes includeWorktrees only when "--worktrees" was given: a
//     linked worktree is not itself a distinct clone someone maintains in
//     the fleet listing, so it stays hidden by default.
//   - "cd", "path" and "open" always pass true: each resolves a query to
//     one specific repository, and a worktree is exactly as valid a
//     destination as its main checkout, the same way a branch name must
//     resolve to the worktree checked out to it.
//   - "status" always passes true: a linked worktree carries its own
//     branch and its own dirty state, distinct from its main checkout's,
//     so it earns its own row.
//   - "sync" and "doctor" always pass false: every worktree of one
//     repository shares that repository's remote and local git
//     configuration, so fetching or checking one again repeats exactly
//     what its main checkout's own pass already covered.
//   - "worktree --repo" passes false: it resolves the query to a main
//     checkout, then asks git for that repository's worktrees itself, so
//     a query matching a repository and each of its worktrees stays
//     unambiguous.
//
// The result is sorted once here, by repoName, before any caller sees
// it: the deleted discoverRepos sorted its own results the same way, and
// every one of its callers inherited that order for free. scan.Walk's
// own order is stable and reproducible, but it is the order git reports
// a repository's worktrees in, following a main checkout's own boundary
// the moment it is found, not necessarily this repository's name among
// its siblings; a caller comparing two runs, "status" above all, needs
// the latter. Sorting here, rather than in each of the five callers that
// would otherwise repeat it, is the same choice this refactor already
// made for the worktree-visibility rule above: state it once so every
// caller inherits it, rather than risking five slightly different
// answers to the same question.
//
// repoName, not the absolute path scan.Walk itself carries, is the sort
// key: it is the exact string "status", "sync", "doctor", "path" and
// "open" already print, so the printed order is the sorted order by
// construction, and it compares portably by "/" regardless of the host
// path separator. Because a linked worktree's own repoName is always
// either an unrelated name or an extension of its main checkout's own
// repoName with a "/" appended (such as this organisation's own
// "<repo>/.claude/worktrees/<branch>" convention), a plain string sort
// always places that worktree immediately after its main checkout and
// before any sibling repository whose name sorts later, never scattered
// elsewhere by whatever order git happened to report it in. A worktree
// git registers somewhere else entirely under root, unrelated to its
// main checkout's own name, sorts wherever its own repoName falls
// instead, exactly like any other repository.
//
// A caller that includes worktrees also gets the ones outside root that
// lie in the repository's configured "worktreeDir", where "worktree add"
// puts them: scan.WithOutsideWorktrees. They are named by their absolute
// path and sort after every repository under root, by that path. Without
// "worktreeDir", or with one inside root, the result is the same as
// before. A worktree outside root that is not in "worktreeDir", that git
// lists as prunable or whose directory is gone, is never reported: git
// registers worktrees in places gitcd did not choose, a scratch directory
// above all.
func scanRepositories(ctx context.Context, cfg config.Config, managedDir string, includeWorktrees bool) ([]scan.Result, error) {
	// A caller that hides worktrees has no use for the ones outside root,
	// so the extra work is only done for a caller that reports them.
	var opts []scan.Option
	if includeWorktrees {
		opts = append(opts, scan.WithOutsideWorktrees())
	}
	results, err := scan.Walk(ctx, cfg.Root, cfg, managedDir, opts...)
	if err != nil {
		return nil, err
	}

	kept := make([]scan.Result, 0, len(results))
	for _, res := range results {
		if res.Repo.IsWorktree && !includeWorktrees {
			continue
		}
		kept = append(kept, res)
	}
	sort.Slice(kept, func(i, j int) bool {
		outsideI, outsideJ := outsideRoot(cfg.Root, kept[i].Repo.Path), outsideRoot(cfg.Root, kept[j].Repo.Path)
		if outsideI != outsideJ {
			return outsideJ
		}
		return repoName(cfg.Root, kept[i].Repo.Path) < repoName(cfg.Root, kept[j].Repo.Path)
	})
	return kept, nil
}

// keepInspectable drops a Result scanRepositories could not resolve rather
// than failing the whole command. It logs each dropped repository with its
// reason at debug level, so "--verbose" shows them, and one warning that
// names how many were dropped, so a scan over a large tree prints one line
// instead of one per repository. A scan that drops nothing logs nothing.
// The warning is logged once per call, so a caller that scans again with
// a discard logger, as "doctor --fix" does, keeps the run at one summary.
// "list" and "doctor" each act on the resolved remote and
// identity profile.Inspect provides, so a repository it could not
// resolve, most commonly one with no configured remote, carries nothing
// they can act on. "cd", "status", "sync", "path" and "open" need only a
// repository's own path, which a Result carries even when it could not
// be inspected, so they call scanRepositories directly instead and keep
// such a repository rather than dropping it. ("open" then reports that
// such a repository has no remote to open.)
func keepInspectable(results []scan.Result, logger *slog.Logger) []scan.Result {
	kept := make([]scan.Result, 0, len(results))
	skipped := 0
	for _, res := range results {
		if res.Err != nil {
			skipped++
			logger.Debug("skipped a repository scan could not inspect", "path", res.Repo.Path, "error", res.Err)
			continue
		}
		kept = append(kept, res)
	}
	if skipped > 0 {
		logger.Warn("repositories the scan could not inspect were skipped, run with --verbose to see why", "count", skipped)
	}
	return kept
}

// repoName renders path as the name "status", "sync", "path", "open" and
// "doctor" report it under: path relative to root, "/" separated
// regardless of platform, so a long host/owner/repo path still reads as
// one recognisable unit rather than an ambiguous bare repository name two
// different owners could both carry. A path outside root, a worktree in
// its configured worktreeDir, has no such relative name, so it is reported
// by its absolute path, "/" separated like the rest.
func repoName(root, path string) string {
	if outsideRoot(root, path) {
		return filepath.ToSlash(path)
	}
	rel, err := filepath.Rel(root, path)
	if err != nil {
		return path
	}
	return filepath.ToSlash(rel)
}

// outsideRoot reports whether path is not root and not below it.
func outsideRoot(root, path string) bool {
	rel, err := filepath.Rel(root, path)
	return err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator))
}

// findByName reports every repository scanRepositories finds under
// cfg.Root, a linked worktree included, whose own directory name is
// exactly name: "path" and "open" both resolve a bare query this way,
// erroring when none or more than one matches rather than guessing.
// Including a worktree in the candidates searched is deliberate, not an
// oversight: see scanRepositories's own doc comment. A repository
// scanRepositories could not resolve is matched on its bare path all the
// same, exactly as the walk "path" and "open" used before this one
// replaced it: neither needs anything profile.Inspect resolves, only the
// path itself.
func findByName(ctx context.Context, cfg config.Config, managedDir, name string, logger *slog.Logger) ([]string, error) {
	results, err := scanRepositories(ctx, cfg, managedDir, true)
	if err != nil {
		return nil, err
	}

	var matches []string
	for _, res := range results {
		if res.Err != nil {
			logger.Debug("a repository scan could not fully inspect still matched by name", "path", res.Repo.Path, "error", res.Err)
		}
		if filepath.Base(res.Repo.Path) == name {
			matches = append(matches, res.Repo.Path)
		}
	}
	return matches, nil
}
