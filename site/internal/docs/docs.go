// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

// Package docs renders the repository's Markdown files to the HTML the site
// shows. docs/ and the README stay canonical: the site holds no copy, and a
// link or an anchor that points nowhere fails the render instead of the
// reader.
package docs

import (
	"bytes"
	"errors"
	"fmt"
	"io/fs"
	"net/url"
	"path"
	"strings"

	"github.com/yuin/goldmark/v2/ast"
	"github.com/yuin/goldmark/v2/extension"
	"github.com/yuin/goldmark/v2/parser"
	"github.com/yuin/goldmark/v2/renderer/html"
	"github.com/yuin/goldmark/v2/text"
)

// RepoURL is the repository the links to files outside the site point at.
const RepoURL = "https://github.com/ostendorf-cloud/gitcd"

// blobRef is the branch the repository links name. The docs are canonical
// on the default branch, so a link to a file outside the site follows it.
const blobRef = "main"

// HomeSlug is the page the README renders to. It is the start page of a
// language, not a page below /docs.
const HomeSlug = "home"

// Source is one Markdown file the site renders.
type Source struct {
	// Slug names the page: the last segment of /<locale>/docs/<slug>, or
	// HomeSlug for the start page.
	Slug string
	// Path is the file, slash separated and relative to the repository root.
	Path string
	// DropTitle removes the first level one heading, for a page whose
	// component writes its own h1.
	DropTitle bool
}

// Sources are the files the site renders, in navigation order.
var Sources = []Source{
	{Slug: HomeSlug, Path: "README.md", DropTitle: true},
	{Slug: "install", Path: "docs/install.md"},
	{Slug: "examples", Path: "docs/examples.md"},
	{Slug: "commands", Path: "docs/commands.md"},
	{Slug: "configuration", Path: "docs/configuration.md"},
}

// Heading is one level two heading of a page, for its table of contents.
type Heading struct {
	ID   string `json:"id"`
	Text string `json:"text"`
}

// Page is one rendered file.
type Page struct {
	Slug     string    `json:"slug"`
	Title    string    `json:"title"`
	HTML     string    `json:"html"`
	Headings []Heading `json:"headings"`
}

// Route is the path of a page in one language: /en/ for the start page and
// /en/docs/commands for the others.
func Route(locale, slug string) string {
	if slug == HomeSlug {
		return "/" + locale + "/"
	}
	return "/" + locale + "/docs/" + slug
}

type parsed struct {
	source Source
	src    []byte
	doc    ast.Node
	ids    map[string]bool
	title  string
}

// Render reads every source from root, the repository root, and returns the
// pages with their links written for locale. It fails on a source that
// cannot be read, a relative link to a file that does not exist and a link
// to an anchor that no heading of the target carries.
func Render(root fs.FS, sources []Source, locale string) ([]Page, error) {
	p := parser.New(
		parser.WithExtensions(extension.NewTableParser()),
		parser.WithAutoHeadingID(),
	)
	r := html.New(html.WithExtensions(extension.NewTableHTMLRenderer()))

	var errs []error
	files := make(map[string]*parsed, len(sources))
	for _, s := range sources {
		src, err := fs.ReadFile(root, s.Path)
		if err != nil {
			errs = append(errs, fmt.Errorf("docs: %w", err))
			continue
		}
		doc := p.Parse(src)
		files[s.Path] = &parsed{source: s, src: src, doc: doc, ids: headingIDs(doc, src), title: firstTitle(doc, src)}
	}
	if err := errors.Join(errs...); err != nil {
		return nil, err
	}

	var pages []Page
	for _, s := range sources {
		f := files[s.Path]
		errs = append(errs, rewriteLinks(f, files, root, locale)...)
		page := Page{Slug: s.Slug, Title: f.title, Headings: levelTwo(f.doc, f.src)}
		if s.DropTitle {
			dropTitle(f.doc)
		}
		var buf bytes.Buffer
		if err := r.Render(&buf, f.src, f.doc); err != nil {
			errs = append(errs, fmt.Errorf("docs: render %s: %w", s.Path, err))
			continue
		}
		page.HTML = buf.String()
		pages = append(pages, page)
	}
	if err := errors.Join(errs...); err != nil {
		return nil, err
	}
	return pages, nil
}

// headingIDs collects the id of every heading, the anchors a link may name.
func headingIDs(doc ast.Node, src []byte) map[string]bool {
	ids := map[string]bool{}
	_ = ast.Walk(doc, func(n ast.Node, entering bool) (ast.WalkStatus, error) {
		if h, ok := n.(*ast.Heading); ok && entering {
			if id, ok := h.Attribute("id"); ok {
				ids[id.Value(src)] = true
			}
		}
		return ast.WalkContinue, nil
	})
	return ids
}

func firstTitle(doc ast.Node, src []byte) string {
	for n := doc.FirstChild(); n != nil; n = n.NextSibling() {
		if h, ok := n.(*ast.Heading); ok && h.Level == 1 {
			return plainText(h, src)
		}
	}
	return ""
}

func dropTitle(doc ast.Node) {
	for n := doc.FirstChild(); n != nil; n = n.NextSibling() {
		if h, ok := n.(*ast.Heading); ok && h.Level == 1 {
			doc.RemoveChild(h)
			return
		}
	}
}

func levelTwo(doc ast.Node, src []byte) []Heading {
	var out []Heading
	for n := doc.FirstChild(); n != nil; n = n.NextSibling() {
		h, ok := n.(*ast.Heading)
		if !ok || h.Level != 2 {
			continue
		}
		id, _ := h.Attribute("id")
		out = append(out, Heading{ID: id.Value(src), Text: plainText(h, src)})
	}
	return out
}

// plainText is the text of a node without markup, code spans included.
func plainText(n ast.Node, src []byte) string {
	var sb strings.Builder
	_ = ast.Walk(n, func(c ast.Node, entering bool) (ast.WalkStatus, error) {
		if !entering {
			return ast.WalkContinue, nil
		}
		switch v := c.(type) {
		case *ast.Text:
			sb.WriteString(v.Value.Value(src))
		case *ast.CodeSpan:
			sb.WriteString(v.Value.Value(src))
		}
		return ast.WalkContinue, nil
	})
	return sb.String()
}

// rewriteLinks points every link of p at the site or at the repository, and
// returns one error per link that cannot be resolved.
func rewriteLinks(p *parsed, files map[string]*parsed, root fs.FS, locale string) []error {
	var errs []error
	_ = ast.Walk(p.doc, func(n ast.Node, entering bool) (ast.WalkStatus, error) {
		link, ok := n.(*ast.Link)
		if !ok || !entering {
			return ast.WalkContinue, nil
		}
		dest, err := rewriteDestination(link.Destination.Value(p.src), p, files, root, locale)
		if err != nil {
			errs = append(errs, fmt.Errorf("docs: %s: %w", p.source.Path, err))
			return ast.WalkContinue, nil
		}
		link.Destination = text.NewSingleLineValueFromString(dest, text.IdentityDecoder)
		return ast.WalkContinue, nil
	})
	return errs
}

func rewriteDestination(dest string, p *parsed, files map[string]*parsed, root fs.FS, locale string) (string, error) {
	if dest == "" {
		return "", errors.New("link with an empty destination")
	}
	u, err := url.Parse(dest)
	if err != nil {
		return "", fmt.Errorf("link %q: %w", dest, err)
	}
	if u.Scheme != "" || u.Host != "" {
		return dest, nil
	}
	if u.Path == "" {
		if !p.ids[u.Fragment] {
			return "", fmt.Errorf("link %q: no heading has the id %q", dest, u.Fragment)
		}
		return dest, nil
	}

	target := path.Join(path.Dir(p.source.Path), u.Path)
	frag := ""
	if u.Fragment != "" {
		frag = "#" + u.Fragment
	}
	if t, ok := files[target]; ok {
		if u.Fragment != "" && !t.ids[u.Fragment] {
			return "", fmt.Errorf("link %q: %s has no heading with the id %q", dest, target, u.Fragment)
		}
		return Route(locale, t.source.Slug) + frag, nil
	}

	info, err := fs.Stat(root, target)
	if err != nil {
		return "", fmt.Errorf("link %q: %w", dest, err)
	}
	kind := "blob"
	if info.IsDir() {
		kind = "tree"
	}
	return RepoURL + "/" + kind + "/" + blobRef + "/" + target + frag, nil
}
