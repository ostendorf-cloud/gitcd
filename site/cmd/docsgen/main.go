// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

// Command docsgen renders README.md and docs/ to the JSON file the site's
// pages import: one list of pages per language, so every link carries the
// prefix of its language. It writes nothing but that file, and the file is
// never committed.
package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"path/filepath"

	"github.com/ostendorf-cloud/gitcd/site/internal/docs"
)

// locales are the site's languages. The documents are English in both.
var locales = []string{"de", "en"}

func main() {
	if err := run(os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run(args []string) error {
	fs := flag.NewFlagSet("docsgen", flag.ContinueOnError)
	root := fs.String("root", "..", "the repository root, where README.md and docs/ sit")
	out := fs.String("out", "web/src/generated/docs.json", "the file to write")
	if err := fs.Parse(args); err != nil {
		return err
	}
	if fs.NArg() != 0 {
		return fmt.Errorf("docsgen: unexpected argument %q", fs.Arg(0))
	}

	rootFS, err := os.OpenRoot(*root)
	if err != nil {
		return fmt.Errorf("docsgen: %w", err)
	}
	// The root is only read, so a failed close loses nothing.
	defer func() { _ = rootFS.Close() }()

	byLocale := map[string]map[string]docs.Page{}
	for _, locale := range locales {
		pages, err := docs.Render(rootFS.FS(), docs.Sources, locale)
		if err != nil {
			return err
		}
		bySlug := make(map[string]docs.Page, len(pages))
		for _, p := range pages {
			bySlug[p.Slug] = p
		}
		byLocale[locale] = bySlug
	}

	body, err := json.MarshalIndent(byLocale, "", "  ")
	if err != nil {
		return fmt.Errorf("docsgen: %w", err)
	}
	if err := os.MkdirAll(filepath.Dir(*out), 0o755); err != nil { //nolint:gosec // build output in the source tree, read by the web build; ordinary 0755/0644
		return fmt.Errorf("docsgen: %w", err)
	}
	if err := os.WriteFile(*out, append(body, '\n'), 0o644); err != nil { //nolint:gosec // build output in the source tree, read by the web build; ordinary 0755/0644
		return fmt.Errorf("docsgen: %w", err)
	}
	return nil
}
