// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

package main

import (
	"bytes"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestRunPath_ResolvesAnExactRepositoryName(t *testing.T) {
	home := setupEnv(t)
	root := filepath.Join(home, "Code")

	dest := filepath.Join(root, "github.com", "acme", "widget")
	initRepository(t, dest)

	var stdout, stderr bytes.Buffer
	code := run([]string{"path", "widget"}, &stdout, &stderr)

	if code != 0 {
		t.Fatalf("path widget = %d, want 0, stderr: %s", code, stderr.String())
	}
	if got := strings.TrimSpace(stdout.String()); got != dest {
		t.Fatalf("path widget stdout = %q, want %q", got, dest)
	}
}

// TestRunPath_ResolvesALinkedWorktreeNestedInsideItsOwnRepository guards
// the worktree visibility rule "path" settles on: a linked worktree, even
// nested at "<repo>/.claude/worktrees/<branch>", is as valid a
// destination as its main checkout, resolved by name exactly as "cd"
// resolves one.
func TestRunPath_ResolvesALinkedWorktreeNestedInsideItsOwnRepository(t *testing.T) {
	home := setupEnv(t)
	root := filepath.Join(home, "Code")

	main := filepath.Join(root, "github.com", "acme", "widget")
	initRepository(t, main)
	runGit(t, main, "remote", "add", "origin", "https://github.com/acme/widget.git")
	worktree := filepath.Join(main, ".claude", "worktrees", "feat-x")
	runGit(t, main, "worktree", "add", worktree, "-b", "feat-x")

	var stdout, stderr bytes.Buffer
	code := run([]string{"path", "feat-x"}, &stdout, &stderr)

	if code != 0 {
		t.Fatalf("path feat-x = %d, want 0, stderr: %s", code, stderr.String())
	}
	if got := strings.TrimSpace(stdout.String()); got != worktree {
		t.Fatalf("path feat-x stdout = %q, want %q", got, worktree)
	}
}

func TestRunPath_NoMatchFails(t *testing.T) {
	setupEnv(t)

	var stdout, stderr bytes.Buffer
	code := run([]string{"path", "nowhere"}, &stdout, &stderr)

	if code == 0 {
		t.Fatal("path nowhere = 0, want a failure for a name that matches nothing")
	}
	if stdout.Len() != 0 {
		t.Fatalf("path nowhere wrote to stdout: %q", stdout.String())
	}
}

func TestRunPath_AmbiguousNameFailsListingEveryCandidate(t *testing.T) {
	home := setupEnv(t)
	root := filepath.Join(home, "Code")

	first := filepath.Join(root, "github.com", "acme", "widget")
	second := filepath.Join(root, "gitlab.com", "acme", "widget")
	initRepository(t, first)
	initRepository(t, second)

	var stdout, stderr bytes.Buffer
	code := run([]string{"path", "widget"}, &stdout, &stderr)

	if code == 0 {
		t.Fatal("path widget = 0, want a failure for an ambiguous name")
	}
	if !strings.Contains(stderr.String(), first) || !strings.Contains(stderr.String(), second) {
		t.Fatalf("path widget stderr = %q, want it to list both candidates", stderr.String())
	}
}

func TestRunPath_HostOwnerRepoShorthandNotClonedYetFails(t *testing.T) {
	setupEnv(t)

	var stdout, stderr bytes.Buffer
	code := run([]string{"path", "github.com/acme/widget"}, &stdout, &stderr)

	if code == 0 {
		t.Fatal("path github.com/acme/widget = 0, want a failure for a repository never cloned")
	}
}

func TestRunPath_RequiresExactlyOneArgument(t *testing.T) {
	setupEnv(t)

	var stdout, stderr bytes.Buffer
	code := run([]string{"path"}, &stdout, &stderr)

	if code != 2 {
		t.Fatalf("path with no argument = %d, want 2", code)
	}
}

func TestRunPath_ShorthandOrigin(t *testing.T) {
	for _, tc := range []struct{ name, origin, reason string }{
		{"https", "https://github.com/acme/widget.git", ""},
		{"ssh", "git@github.com:acme/widget.git", ""},
		{"alias", "git@github-work:acme/widget.git", ""},
		{"folder", "", "not a repository"},
		{"missing", "", "read the origin"},
		{"unreadable", "", "read the origin"},
		{"malformed", "invalid", "cannot parse"},
		{"different", "https://github.com/acme/other.git", "different remote"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			home := setupEnv(t)
			writeFile(t, filepath.Join(home, ".gitcd.yaml"), "hosts:\n  github.com:\n    aliases: [github-work]\n")
			dest := filepath.Join(home, "Code", "github.com", "acme", "widget")
			if tc.name == "folder" {
				if err := os.MkdirAll(dest, 0o700); err != nil {
					t.Fatal(err)
				}
			} else {
				initRepository(t, dest)
				if tc.name == "unreadable" {
					writeFile(t, filepath.Join(dest, ".git", "config"), "[broken")
				}
				if tc.name == "missing" {
					runGit(t, home, "config", "--global", "remote.origin.url", "https://github.com/acme/widget.git")
				}
				if tc.origin != "" {
					addRemote(t, dest, tc.origin)
				}
			}
			var out, diag bytes.Buffer
			code := run([]string{"path", "github.com/acme/widget"}, &out, &diag)
			if tc.reason == "" {
				if code != 0 || out.String() != dest+"\n" || diag.Len() != 0 {
					t.Fatalf("path = %d, %q, %q", code, out.String(), diag.String())
				}
			} else if code != 1 || out.Len() != 0 || !strings.Contains(diag.String(), "gitcd path:") || !strings.Contains(diag.String(), tc.reason) {
				t.Fatalf("path = %d, %q, %q, want failure with %q", code, out.String(), diag.String(), tc.reason)
			}
		})
	}
}
