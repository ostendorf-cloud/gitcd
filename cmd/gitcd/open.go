// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"

	"github.com/ostendorf-cloud/gitcd/internal/config"
	"github.com/ostendorf-cloud/gitcd/internal/git"
	"github.com/ostendorf-cloud/gitcd/internal/gitconfig"
	"github.com/ostendorf-cloud/gitcd/internal/layout"
	"github.com/ostendorf-cloud/gitcd/internal/remote"
)

// runOpen implements "gitcd open [query]": it resolves query the same
// way "gitcd path" does, an exact repository name or an already cloned
// "host/owner/repo" shorthand, defaulting to the current directory when
// query is left out, and opens that repository's remote in a browser.
// "--print" prints the URL on stdout instead of launching anything, the
// only path a test exercises: launching a real browser is never
// something a test does.
func runOpen(args []string, stdout, stderr io.Writer) int {
	fset := flag.NewFlagSet("gitcd open", flag.ContinueOnError)
	fset.SetOutput(stderr)
	printOnly := fset.Bool("print", false, "print the URL instead of opening a browser")
	verbose := fset.Bool("verbose", false, "enable debug logging on stderr")
	if err := fset.Parse(args); err != nil {
		return 2
	}
	if fset.NArg() > 1 {
		fmt.Fprintln(stderr, "gitcd open: at most one query is accepted")
		fset.Usage()
		return 2
	}
	logger := newLogger(*verbose, stderr)
	ctx := context.Background()

	cfg, err := config.Load()
	if err != nil {
		fmt.Fprintf(stderr, "gitcd open: %v\n", err)
		return 1
	}
	home, err := os.UserHomeDir()
	if err != nil {
		fmt.Fprintf(stderr, "gitcd open: %v\n", err)
		return 1
	}

	path, err := resolveOpenTarget(ctx, cfg, gitconfig.Dir(home), argOrDefault(fset, "."), logger)
	if err != nil {
		fmt.Fprintf(stderr, "gitcd open: %v\n", err)
		return 1
	}
	logger.Debug("resolved repository", "path", path)

	return openRepo(ctx, stdout, stderr, cfg, path, *printOnly, launchBrowser)
}

// argOrDefault returns fset's one positional argument, or def when none
// was given.
func argOrDefault(fset *flag.FlagSet, def string) string {
	if fset.NArg() == 1 {
		return fset.Arg(0)
	}
	return def
}

// resolveOpenTarget resolves query to a repository path, exactly as
// "gitcd path" would: a literal path or "." is used as given, a query
// containing "/" is a "host/owner/repo" shorthand that must already be
// cloned, and anything else is an exact repository name, a linked
// worktree included, searched for under cfg.Root.
func resolveOpenTarget(ctx context.Context, cfg config.Config, managedDir, query string, logger *slog.Logger) (string, error) {
	if query == "." || query == "" {
		return query, nil
	}
	if !strings.Contains(query, "/") {
		matches, err := findByName(ctx, cfg, managedDir, query, logger)
		if err != nil {
			return "", fmt.Errorf("search %s: %w", cfg.Root, err)
		}
		switch len(matches) {
		case 0:
			return "", fmt.Errorf("no repository named %q under %s", query, cfg.Root)
		case 1:
			return matches[0], nil
		default:
			return "", fmt.Errorf("%q matches more than one repository: %s", query, strings.Join(matches, ", "))
		}
	}

	r, err := remote.Parse(query, cfg.AliasMap())
	if err != nil {
		return "", err
	}
	rel, err := layout.Render(cfg.LayoutFor(r.Host), r)
	if err != nil {
		return "", err
	}
	dest := filepath.Join(cfg.Root, rel)
	if _, err := os.Stat(dest); err != nil {
		return "", fmt.Errorf("%s has not been cloned yet", dest)
	}
	return dest, nil
}

// openRepo reads path's own remote, renders its web URL and either
// prints it or hands it to launch.
func openRepo(
	ctx context.Context, stdout, stderr io.Writer, cfg config.Config, path string, printOnly bool,
	launch func(context.Context, string) error,
) int {
	url, err := webURL(ctx, cfg, path)
	if err != nil {
		fmt.Fprintf(stderr, "gitcd open: %v\n", err)
		return 1
	}

	if printOnly {
		fmt.Fprintln(stdout, url)
		return 0
	}

	if err := checkWebURL(url); err != nil {
		fmt.Fprintf(stderr, "gitcd open: %v\n", err)
		return 1
	}

	if err := launch(ctx, url); err != nil {
		fmt.Fprintf(stderr, "gitcd open: %v\n", err)
		return 1
	}
	fmt.Fprintf(stderr, "gitcd open: opened %s\n", url)
	return 0
}

// errNoRemoteToOpen is what "open" fails with for a repository, or a
// worktree of one, that carries no "origin" remote: there is no web URL to
// open.
var errNoRemoteToOpen = errors.New("the repository has no remote to open")

// webURL reads path's own origin remote and renders its web URL. A
// repository with no origin remote fails with errNoRemoteToOpen: "git
// config --get" exits 1 for an unset key.
func webURL(ctx context.Context, cfg config.Config, path string) (string, error) {
	remoteURL, err := git.RemoteURL(ctx, path)
	if err != nil {
		var exitErr *exec.ExitError
		if errors.As(err, &exitErr) && exitErr.ExitCode() == 1 {
			return "", fmt.Errorf("%s: %w", path, errNoRemoteToOpen)
		}
		return "", err
	}
	r, err := remote.Parse(remoteURL, cfg.AliasMap())
	if err != nil {
		return "", fmt.Errorf("parse the remote of %s: %w", path, err)
	}
	return r.WebURL(), nil
}

// errUnsafeWebURL is what "open" fails with for a web URL that holds a
// character a browser launch does not accept.
var errUnsafeWebURL = errors.New("open: the web URL holds a character a browser launch does not accept")

// checkWebURL fails with errUnsafeWebURL unless url starts with "https://"
// and every byte is one of A-Z a-z 0-9 - . _ ~ / : %. The percent sign stays
// allowed because an Azure DevOps project with a space is written as "%20",
// and the colon because a host may carry a port. It runs on every OS before
// any launch, since the URL comes from the repository's own origin remote.
func checkWebURL(url string) error {
	if !strings.HasPrefix(url, "https://") {
		return fmt.Errorf("%w: %q is not an https URL", errUnsafeWebURL, url)
	}
	for i := 0; i < len(url); i++ {
		if !isWebURLByte(url[i]) {
			return fmt.Errorf("%w: %q in %q", errUnsafeWebURL, string(url[i]), url)
		}
	}
	return nil
}

func isWebURLByte(c byte) bool {
	switch {
	case c >= 'A' && c <= 'Z', c >= 'a' && c <= 'z', c >= '0' && c <= '9':
		return true
	}
	return strings.IndexByte("-._~/:%", c) >= 0
}

// browserCommand returns the command that opens url on goos: "open" on
// macOS, "rundll32 url.dll,FileProtocolHandler" on Windows and "xdg-open"
// elsewhere. The URL is always one argument of its own.
func browserCommand(goos, url string) (name string, args []string) {
	switch goos {
	case "darwin":
		return "open", []string{url}
	case "windows":
		return "rundll32", []string{"url.dll,FileProtocolHandler", url}
	default:
		return "xdg-open", []string{url}
	}
}

// launchBrowser opens url in the platform's own browser command: "open"
// on macOS, "xdg-open" on Linux and the other Unix targets, and
// "rundll32 url.dll,FileProtocolHandler" on Windows. Windows does not go
// through "cmd /c start", because cmd.exe would parse the URL as a command
// line and act on "&", "|", "^" or "%VAR%" in it. No command goes through a
// shell. None of these are a dependency gitcd carries; every platform
// already ships the command that opens a URL.
func launchBrowser(ctx context.Context, url string) error {
	name, args := browserCommand(runtime.GOOS, url)
	if err := exec.CommandContext(ctx, name, args...).Run(); err != nil {
		return fmt.Errorf("open: launch a browser for %s: %w", url, err)
	}
	return nil
}
