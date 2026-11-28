// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

package docs_test

import (
	"os"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/ostendorf-cloud/gitcd/site/internal/docs"
)

func fixture() fstest.MapFS {
	return fstest.MapFS{
		"README.md": {Data: []byte("# gitcd\n\nIntro.\n\n## Use\n\nSee [the commands](docs/commands.md#clone) and " +
			"[the guide](CONTRIBUTING.md) or [Go](https://go.dev/).\n")},
		"docs/commands.md": {Data: []byte("# Commands\n\n## clone\n\nBack to the [README](../README.md#use).\n\n" +
			"## Identity: git config and `apply`\n\nSee [this](#identity-git-config-and-apply).\n\n" +
			"| Key | Does |\n| --- | --- |\n| `a` | b |\n")},
		"CONTRIBUTING.md":  {Data: []byte("# Contributing\n")},
		"docs/adr/0001.md": {Data: []byte("# One\n")},
	}
}

var pair = []docs.Source{
	{Slug: docs.HomeSlug, Path: "README.md", DropTitle: true},
	{Slug: "commands", Path: "docs/commands.md"},
}

func page(t *testing.T, pages []docs.Page, slug string) docs.Page {
	t.Helper()
	for _, p := range pages {
		if p.Slug == slug {
			return p
		}
	}
	t.Fatalf("no page %q in the result", slug)
	return docs.Page{}
}

func TestRenderWritesLinksForTheLocale(t *testing.T) {
	for _, tc := range []struct {
		locale string
		want   []string
	}{
		{"en", []string{`href="/en/docs/commands#clone"`, `href="` + docs.RepoURL + `/blob/main/CONTRIBUTING.md"`, `href="https://go.dev/"`}},
		{"de", []string{`href="/de/docs/commands#clone"`}},
	} {
		pages, err := docs.Render(fixture(), pair, tc.locale)
		if err != nil {
			t.Fatalf("Render(%s) error = %v", tc.locale, err)
		}
		got := page(t, pages, docs.HomeSlug).HTML
		for _, w := range tc.want {
			if !strings.Contains(got, w) {
				t.Errorf("home page (%s) lacks %s in\n%s", tc.locale, w, got)
			}
		}
	}
}

func TestRenderLinksBackToTheStartPage(t *testing.T) {
	pages, err := docs.Render(fixture(), pair, "en")
	if err != nil {
		t.Fatalf("Render() error = %v", err)
	}
	if got := page(t, pages, "commands").HTML; !strings.Contains(got, `href="/en/#use"`) {
		t.Errorf("commands page does not link to the start page section:\n%s", got)
	}
}

func TestRenderDropsTheTitleOnlyWhereAsked(t *testing.T) {
	pages, err := docs.Render(fixture(), pair, "en")
	if err != nil {
		t.Fatalf("Render() error = %v", err)
	}
	if got := page(t, pages, docs.HomeSlug); strings.Contains(got.HTML, "<h1") || got.Title != "gitcd" {
		t.Errorf("home page = title %q, html %q, want the title kept and the h1 dropped", got.Title, got.HTML)
	}
	if got := page(t, pages, "commands").HTML; !strings.Contains(got, "<h1") {
		t.Errorf("commands page lost its h1:\n%s", got)
	}
}

func TestRenderGivesHeadingsTheIDsGitHubGives(t *testing.T) {
	pages, err := docs.Render(fixture(), pair, "en")
	if err != nil {
		t.Fatalf("Render() error = %v", err)
	}
	p := page(t, pages, "commands")
	if !strings.Contains(p.HTML, `id="identity-git-config-and-apply"`) {
		t.Errorf("heading id missing:\n%s", p.HTML)
	}
	want := []docs.Heading{{ID: "clone", Text: "clone"}, {ID: "identity-git-config-and-apply", Text: "Identity: git config and apply"}}
	if len(p.Headings) != len(want) || p.Headings[0] != want[0] || p.Headings[1] != want[1] {
		t.Errorf("Headings = %+v, want %+v", p.Headings, want)
	}
}

func TestRenderKeepsTables(t *testing.T) {
	pages, err := docs.Render(fixture(), pair, "en")
	if err != nil {
		t.Fatalf("Render() error = %v", err)
	}
	if got := page(t, pages, "commands").HTML; !strings.Contains(got, "<table>") {
		t.Errorf("table not rendered:\n%s", got)
	}
}

func TestRenderRejectsABrokenLink(t *testing.T) {
	for name, body := range map[string]string{
		"an anchor the target lacks": "# gitcd\n\n[x](docs/commands.md#nope)\n",
		"an anchor the page lacks":   "# gitcd\n\n[x](#nope)\n",
		"a file that does not exist": "# gitcd\n\n[x](docs/gone.md)\n",
		"an empty destination":       "# gitcd\n\n[x]()\n",
	} {
		t.Run(name, func(t *testing.T) {
			root := fixture()
			root["README.md"] = &fstest.MapFile{Data: []byte(body)}
			if _, err := docs.Render(root, pair, "en"); err == nil {
				t.Fatal("Render() error = nil, want the broken link reported")
			}
		})
	}
}

func TestRenderRejectsAMissingSource(t *testing.T) {
	root := fixture()
	delete(root, "docs/commands.md")
	if _, err := docs.Render(root, pair, "en"); err == nil {
		t.Fatal("Render() error = nil, want the missing source reported")
	}
}

// TestRepositoryDocsRender is the check that keeps README.md and docs/ in
// step with the site: a renamed heading or a moved file that a link still
// names fails here, in the pull request that broke it.
func TestRepositoryDocsRender(t *testing.T) {
	root := os.DirFS("../../..")
	for _, locale := range []string{"de", "en"} {
		pages, err := docs.Render(root, docs.Sources, locale)
		if err != nil {
			t.Fatalf("Render(%s) error = %v", locale, err)
		}
		if len(pages) != len(docs.Sources) {
			t.Errorf("Render(%s) returned %d pages, want %d", locale, len(pages), len(docs.Sources))
		}
		for _, p := range pages {
			if p.HTML == "" || p.Title == "" {
				t.Errorf("page %s (%s) has no title or no content", p.Slug, locale)
			}
		}
	}
}
