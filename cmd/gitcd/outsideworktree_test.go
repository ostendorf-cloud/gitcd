// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

package main

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// outsideFixture is a managed repository whose worktreeDir lies outside the
// clone root. added is a worktree "worktree add" created there, pruned one
// in the same directory whose checkout is gone, stray one git registered in
// a scratch directory worktreeDir does not name.
type outsideFixture struct {
	home, main           string
	added, pruned, stray string
}

func newOutsideFixture(t *testing.T) outsideFixture {
	t.Helper()
	home := setupEnv(t)
	main := filepath.Join(home, "Code", "github.com", "acme", "widget")
	initRepository(t, main)
	addRemote(t, main, "https://github.com/acme/widget.git")

	dir := filepath.Join(t.TempDir(), "worktrees")
	worktreeConfig(t, home, "worktreeDir: '"+filepath.ToSlash(dir)+"/{repo}'\n")
	t.Chdir(main)

	var stdout, stderr bytes.Buffer
	if code := run([]string{"worktree", "add", "feat/40-search"}, &stdout, &stderr); code != 0 {
		t.Fatalf("worktree add = %d, want 0, stderr: %s", code, stderr.String())
	}
	f := outsideFixture{
		home:   home,
		main:   main,
		added:  strings.TrimSpace(stdout.String()),
		pruned: filepath.Join(dir, "widget", "gone"),
		stray:  filepath.Join(t.TempDir(), "stray"),
	}
	runGit(t, main, "worktree", "add", "-b", "gone", f.pruned)
	runGit(t, main, "worktree", "add", "-b", "stray", f.stray)
	if err := os.RemoveAll(f.pruned); err != nil {
		t.Fatalf("remove %s: %v", f.pruned, err)
	}
	return f
}

func TestRunList_WorktreesFlagIncludesTheWorktreeDirectoryOutsideRoot(t *testing.T) {
	f := newOutsideFixture(t)

	var stdout, stderr bytes.Buffer
	code := run([]string{"list", "--worktrees"}, &stdout, &stderr)

	if code != 0 {
		t.Fatalf("list --worktrees = %d, want 0, stderr: %s", code, stderr.String())
	}
	got := strings.Fields(strings.TrimSpace(stdout.String()))
	want := []string{f.main, f.added}
	if len(got) != 2 || got[0] != want[0] || got[1] != want[1] {
		t.Fatalf("list --worktrees stdout = %v, want %v: the worktree git would prune and the one outside worktreeDir stay hidden", got, want)
	}
}

func TestRunList_WithoutTheFlagHidesTheWorktreeDirectoryOutsideRoot(t *testing.T) {
	f := newOutsideFixture(t)

	var stdout, stderr bytes.Buffer
	code := run([]string{"list"}, &stdout, &stderr)

	if code != 0 {
		t.Fatalf("list = %d, want 0, stderr: %s", code, stderr.String())
	}
	if got := strings.TrimSpace(stdout.String()); got != f.main {
		t.Fatalf("list stdout = %q, want only %q", got, f.main)
	}
}

func TestRunList_JSONMarksTheWorktreeOutsideRoot(t *testing.T) {
	f := newOutsideFixture(t)

	var stdout, stderr bytes.Buffer
	code := run([]string{"list", "--worktrees", "--json"}, &stdout, &stderr)

	if code != 0 {
		t.Fatalf("list --worktrees --json = %d, want 0, stderr: %s", code, stderr.String())
	}
	var entries []listEntry
	if err := json.Unmarshal(stdout.Bytes(), &entries); err != nil {
		t.Fatalf("list --worktrees --json did not print valid JSON: %v: %s", err, stdout.String())
	}
	if len(entries) != 2 || entries[1].Path != f.added || !entries[1].Worktree {
		t.Fatalf("list --worktrees --json = %+v, want the main checkout then %s as a worktree", entries, f.added)
	}
	if want := "https://github.com/acme/widget.git"; entries[1].Remote != want {
		t.Fatalf("list --worktrees --json remote of the worktree = %q, want %q", entries[1].Remote, want)
	}
}

func TestRunCd_ResolvesAWorktreeInTheWorktreeDirectoryOutsideRoot(t *testing.T) {
	f := newOutsideFixture(t)

	var stdout, stderr bytes.Buffer
	code := run([]string{"cd", "40-search"}, &stdout, &stderr)

	if code != 0 {
		t.Fatalf("cd 40-search = %d, want 0, stderr: %s", code, stderr.String())
	}
	if got := strings.TrimSpace(stdout.String()); got != f.added {
		t.Fatalf("cd 40-search stdout = %q, want %q", got, f.added)
	}
}

func TestRunCd_DoesNotResolveAWorktreeOutsideTheWorktreeDirectory(t *testing.T) {
	newOutsideFixture(t)

	for _, query := range []string{"stray", "gone"} {
		var stdout, stderr bytes.Buffer
		code := run([]string{"cd", query}, &stdout, &stderr)

		if code != 1 {
			t.Fatalf("cd %s = %d, want 1, stdout: %s", query, code, stdout.String())
		}
		if stdout.Len() != 0 {
			t.Fatalf("cd %s stdout = %q, want nothing", query, stdout.String())
		}
	}
}

func TestRunStatus_GivesTheWorktreeOutsideRootARowNamedByItsAbsolutePath(t *testing.T) {
	f := newOutsideFixture(t)

	var stdout, stderr bytes.Buffer
	code := run([]string{"status", "--json"}, &stdout, &stderr)

	if code != 0 {
		t.Fatalf("status --json = %d, want 0, stderr: %s", code, stderr.String())
	}
	var rows []repoStatus
	if err := json.Unmarshal(stdout.Bytes(), &rows); err != nil {
		t.Fatalf("status --json produced invalid JSON: %v: %s", err, stdout.String())
	}
	if len(rows) != 2 {
		t.Fatalf("status --json = %d rows, want 2: %+v", len(rows), rows)
	}
	if want := "github.com/acme/widget"; rows[0].Name != want {
		t.Fatalf("status --json first row name = %q, want %q", rows[0].Name, want)
	}
	if rows[1].Name != filepath.ToSlash(f.added) || rows[1].Branch != "feat/40-search" {
		t.Fatalf("status --json second row = %+v, want name %q on branch feat/40-search", rows[1], filepath.ToSlash(f.added))
	}
}

func TestRepoName_NamesAPathOutsideRootByItsAbsolutePath(t *testing.T) {
	root := filepath.Join(t.TempDir(), "Code")
	outside := filepath.Join(t.TempDir(), "worktrees", "widget")

	tests := []struct {
		name string
		path string
		want string
	}{
		{name: "a repository under root", path: filepath.Join(root, "github.com", "acme", "widget"), want: "github.com/acme/widget"},
		{name: "a path outside root", path: outside, want: filepath.ToSlash(outside)},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := repoName(root, tt.path); got != tt.want {
				t.Fatalf("repoName(%q, %q) = %q, want %q", root, tt.path, got, tt.want)
			}
		})
	}
}

// TestRunList_WorktreeDirectoryUnsetOrInsideRootChangesNothing is the
// unchanged case: with no worktreeDir, or one inside root, a worktree in a
// scratch directory outside root stays unreported, and the ones inside root
// are reported as before.
func TestRunList_WorktreeDirectoryUnsetOrInsideRootChangesNothing(t *testing.T) {
	tests := []struct {
		name   string
		config string
	}{
		{name: "worktreeDir unset", config: ""},
		{name: "worktreeDir inside the repository", config: "worktreeDir: .worktrees\n"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			home := setupEnv(t)
			main := filepath.Join(home, "Code", "github.com", "acme", "widget")
			initRepository(t, main)
			addRemote(t, main, "https://github.com/acme/widget.git")
			if tt.config != "" {
				worktreeConfig(t, home, tt.config)
			}
			nested := filepath.Join(main, ".worktrees", "inside")
			runGit(t, main, "worktree", "add", "-b", "inside", nested)
			runGit(t, main, "worktree", "add", "-b", "stray", filepath.Join(t.TempDir(), "stray"))

			var stdout, stderr bytes.Buffer
			code := run([]string{"list", "--worktrees"}, &stdout, &stderr)

			if code != 0 {
				t.Fatalf("list --worktrees = %d, want 0, stderr: %s", code, stderr.String())
			}
			got := strings.Fields(strings.TrimSpace(stdout.String()))
			if len(got) != 2 || got[0] != main || got[1] != nested {
				t.Fatalf("list --worktrees stdout = %v, want %v", got, []string{main, nested})
			}
		})
	}
}
