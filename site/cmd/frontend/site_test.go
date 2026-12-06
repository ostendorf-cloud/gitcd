// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

package main

import (
	"context"
	"encoding/json"
	"io"
	"io/fs"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"regexp"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/ostendorf-cloud/govue/frontend"
	"github.com/ostendorf-cloud/govue/themeboot"

	"github.com/ostendorf-cloud/gitcd/site/internal/frontendconfig"
)

const (
	testWebsiteID = "0f1e2d3c-4b5a-4968-8776-655443322110"
	visitorUA     = "Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0"
	// visitorAddr is a documentation address that counts as public.
	visitorAddr = "203.0.113.7:4000"
)

// build is the real embedded build: the output "task site:web:build" and
// "task site:web:prerender" wrote. Every test here runs against it.
func build(t *testing.T) fs.FS {
	t.Helper()
	b, err := fs.Sub(distFS, "dist")
	if err != nil {
		t.Fatalf("embedded build: %v", err)
	}
	if _, err := fs.Stat(b, "sitemap.xml"); err != nil {
		t.Fatalf("embedded build has no sitemap.xml: %v; run task site:web:prerender first", err)
	}
	return b
}

// testOperator is the operator every test server runs with: invented facts on a
// reserved example domain. The repository holds no real operator fact.
var testOperator = map[string]string{
	"OPERATOR_NAME":        "Example Operator",
	"OPERATOR_STREET":      "Example Street 1",
	"OPERATOR_POSTAL_CODE": "12345",
	"OPERATOR_CITY":        "Example City",
	"OPERATOR_EMAIL":       "contact@example.com",
}

func loadConfig(t *testing.T, env map[string]string) frontendconfig.Config {
	t.Helper()
	merged := map[string]string{"RATE_LIMIT_BURST": "100000", "RATE_LIMIT_PER": "1s"}
	for k, v := range testOperator {
		merged[k] = v
	}
	for k, v := range env {
		merged[k] = v
	}
	cfg, err := frontendconfig.Load(func(k string) string { return merged[k] })
	if err != nil {
		t.Fatalf("frontendconfig.Load() error = %v", err)
	}
	return cfg
}

func server(t *testing.T, env map[string]string, o options) *frontend.Server {
	t.Helper()
	s, err := newServer(loadConfig(t, env), build(t), slog.New(slog.DiscardHandler), o)
	if err != nil {
		t.Fatalf("newServer() error = %v", err)
	}
	return s
}

func visit(t *testing.T, h http.Handler, target string, header http.Header) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, target, nil)
	req.RemoteAddr = visitorAddr
	req.Header.Set("User-Agent", visitorUA)
	for k, v := range header {
		req.Header[k] = v
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

// TestRealBuildStartsTheFrontend feeds the real prerender output to govue's
// frontend.New: a page with its own icon links, theme-color tag or boot
// script, a missing 404 page or legal page, or a bad asset name would make it
// refuse to start.
func TestRealBuildStartsTheFrontend(t *testing.T) {
	server(t, nil, options{})
}

// TestPagesAnswerWithTheirLanguage proves every page of both languages is
// served, with security headers and the boot script hash in the policy.
func TestPagesAnswerWithTheirLanguage(t *testing.T) {
	h := server(t, nil, options{}).Handler()
	wantHash := themeboot.Hash()
	for _, tc := range []struct {
		path   string
		status int
		lang   string
	}{
		{"/de/", http.StatusOK, "de"},
		{"/en/", http.StatusOK, "en"},
		{"/de/docs/install", http.StatusOK, "de"},
		{"/en/docs/commands", http.StatusOK, "en"},
		{"/de/docs/examples", http.StatusOK, "de"},
		{"/en/docs/configuration", http.StatusOK, "en"},
		{"/de/imprint", http.StatusOK, "de"},
		{"/en/privacy", http.StatusOK, "en"},
		{"/nope", http.StatusNotFound, "de"},
		{"/en/nope", http.StatusNotFound, "en"},
	} {
		rec := visit(t, h, tc.path, nil)
		if rec.Code != tc.status {
			t.Fatalf("GET %s status = %d, want %d", tc.path, rec.Code, tc.status)
		}
		if got := rec.Header().Get("Content-Type"); got != "text/html; charset=utf-8" {
			t.Errorf("GET %s Content-Type = %q", tc.path, got)
		}
		if !strings.Contains(rec.Body.String(), `<html lang="`+tc.lang+`"`) {
			t.Errorf("GET %s is not a %s page", tc.path, tc.lang)
		}
		for _, name := range []string{"Strict-Transport-Security", "X-Content-Type-Options", "X-Frame-Options"} {
			if rec.Header().Get(name) == "" {
				t.Errorf("GET %s lacks %s", tc.path, name)
			}
		}
		if csp := rec.Header().Get("Content-Security-Policy"); !strings.Contains(csp, wantHash) {
			t.Errorf("GET %s policy %q lacks the boot script hash %q", tc.path, csp, wantHash)
		}
	}
}

// TestPlainHTTPDropsOnlyHSTS proves ALLOW_PLAIN_HTTP removes only
// Strict-Transport-Security.
func TestPlainHTTPDropsOnlyHSTS(t *testing.T) {
	h := server(t, map[string]string{"ALLOW_PLAIN_HTTP": "true"}, options{}).Handler()
	rec := visit(t, h, "/de/", nil)
	if rec.Header().Get("Strict-Transport-Security") != "" {
		t.Error("Strict-Transport-Security is set with ALLOW_PLAIN_HTTP")
	}
	if rec.Header().Get("X-Frame-Options") != "DENY" || rec.Header().Get("Content-Security-Policy") == "" {
		t.Error("other security headers are missing")
	}
}

// TestRedirects proves the root sends to a language with German as the
// default, the legal aliases reach the legal pages and the site has no terms
// page: /terms and /agb stay 404.
func TestRedirects(t *testing.T) {
	h := server(t, nil, options{}).Handler()
	for _, tc := range []struct {
		path, location string
		status         int
	}{
		{"/", "/de/", http.StatusFound},
		{"/de", "/de/", http.StatusMovedPermanently},
		{"/de/imprint/", "/de/imprint", http.StatusMovedPermanently},
		{"/impressum", "/de/imprint", http.StatusFound},
		{"/datenschutz", "/de/privacy", http.StatusFound},
		{"/imprint", "/de/imprint", http.StatusFound},
		{"/terms", "", http.StatusNotFound},
		{"/agb", "", http.StatusNotFound},
		{"/de/terms", "", http.StatusNotFound},
		{"/en/agb", "", http.StatusNotFound},
	} {
		rec := visit(t, h, tc.path, nil)
		if rec.Code != tc.status || rec.Header().Get("Location") != tc.location {
			t.Errorf("GET %s = %d %q, want %d %q", tc.path, rec.Code, rec.Header().Get("Location"),
				tc.status, tc.location)
		}
	}
	rec := visit(t, h, "/", http.Header{"Accept-Language": {"en-GB,en;q=0.9"}})
	if rec.Header().Get("Location") != "/en/" {
		t.Errorf("GET / with English = %q, want /en/", rec.Header().Get("Location"))
	}
}

// TestPublicFiles proves the favicon files, robots.txt and the sitemap are
// served, and the sitemap names the public origin.
func TestPublicFiles(t *testing.T) {
	h := server(t, nil, options{}).Handler()
	for path, contentType := range map[string]string{
		"/favicon.svg":          "image/svg+xml",
		"/favicon-32x32.png":    "image/png",
		"/apple-touch-icon.png": "image/png",
		"/robots.txt":           "text/plain; charset=utf-8",
		"/sitemap.xml":          "application/xml; charset=utf-8",
	} {
		rec := visit(t, h, path, nil)
		if rec.Code != http.StatusOK || rec.Header().Get("Content-Type") != contentType {
			t.Errorf("GET %s = %d %q, want 200 %q", path, rec.Code, rec.Header().Get("Content-Type"), contentType)
		}
	}
	sitemap := visit(t, h, "/sitemap.xml", nil).Body.String()
	if !strings.Contains(sitemap, "<loc>https://gitcd.ostendorf.cloud/de/docs/install</loc>") {
		t.Errorf("sitemap.xml lacks the install page of the public origin: %s", sitemap)
	}
	if strings.Contains(sitemap, "/terms") || strings.Contains(sitemap, "/agb") {
		t.Error("sitemap.xml lists a terms page")
	}
	robots := visit(t, h, "/robots.txt", nil).Body.String()
	if !strings.Contains(robots, "Sitemap: https://gitcd.ostendorf.cloud/sitemap.xml") {
		t.Errorf("robots.txt = %q, want the production sitemap", robots)
	}
}

// TestPageRateLimitAnswers429 proves one client address that passes its burst
// gets 429 with a Retry-After header.
func TestPageRateLimitAnswers429(t *testing.T) {
	h := server(t, map[string]string{"RATE_LIMIT_BURST": "2", "RATE_LIMIT_PER": "1h"}, options{}).Handler()
	var last *httptest.ResponseRecorder
	for range 4 {
		last = visit(t, h, "/de/", nil)
	}
	if last.Code != http.StatusTooManyRequests {
		t.Fatalf("GET /de/ after the burst = %d, want 429", last.Code)
	}
	if last.Header().Get("Retry-After") == "" {
		t.Error("the 429 answer has no Retry-After header")
	}
}

// fakeUmami records the page views the analytics client posts.
type fakeUmami struct {
	mu    sync.Mutex
	posts []string
}

func (f *fakeUmami) RoundTrip(req *http.Request) (*http.Response, error) {
	body, _ := io.ReadAll(req.Body)
	f.mu.Lock()
	f.posts = append(f.posts, string(body))
	f.mu.Unlock()
	return &http.Response{
		StatusCode: http.StatusOK, Header: http.Header{},
		Body: io.NopCloser(strings.NewReader("")), Request: req,
	}, nil
}

// urls are the page URLs of every view posted.
func (f *fakeUmami) urls(t *testing.T) []string {
	t.Helper()
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []string
	for _, p := range f.posts {
		var event struct {
			Payload struct {
				URL      string `json:"url"`
				Hostname string `json:"hostname"`
			} `json:"payload"`
		}
		if err := json.Unmarshal([]byte(p), &event); err != nil {
			t.Fatalf("decode view %q: %v", p, err)
		}
		if event.Payload.Hostname != "gitcd.ostendorf.cloud" {
			t.Errorf("view hostname = %q, want gitcd.ostendorf.cloud", event.Payload.Hostname)
		}
		out = append(out, event.Payload.URL)
	}
	return out
}

// TestAnalyticsCountsOnlyPages proves page views are counted for a page
// answered with 200, by its pattern and without the query, and never for a
// redirect, an alias, a 404, a public file, robots.txt or the sitemap.
func TestAnalyticsCountsOnlyPages(t *testing.T) {
	fake := &fakeUmami{}
	s := server(t, map[string]string{
		"UMAMI_URL":        "https://umami.example.test",
		"UMAMI_WEBSITE_ID": testWebsiteID,
	}, options{umamiHTTP: &http.Client{Transport: fake}})
	h := s.Handler()

	visit(t, h, "/de/imprint?utm_source=x", nil)
	visit(t, h, "/en/", nil)
	for _, path := range []string{
		"/impressum", "/de", "/", "/nope", "/de/nope", "/terms",
		"/robots.txt", "/sitemap.xml", "/favicon.svg",
	} {
		visit(t, h, path, http.Header{"Accept-Language": {"de"}})
	}

	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	if err := s.Close(ctx); err != nil {
		t.Fatalf("Close() error = %v", err)
	}
	// The client posts from several workers, so the order is not fixed.
	got := fake.urls(t)
	slices.Sort(got)
	want := []string{"/de/imprint", "/en/"}
	if strings.Join(got, " ") != strings.Join(want, " ") {
		t.Errorf("counted %q, want %q", got, want)
	}
}

// TestCountsNothingWithoutUmami proves a site started without Umami settings
// posts nothing.
func TestCountsNothingWithoutUmami(t *testing.T) {
	fake := &fakeUmami{}
	s := server(t, nil, options{umamiHTTP: &http.Client{Transport: fake}})
	visit(t, s.Handler(), "/de/", nil)
	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	if err := s.Close(ctx); err != nil {
		t.Fatalf("Close() error = %v", err)
	}
	if got := fake.urls(t); len(got) != 0 {
		t.Errorf("counted %q without Umami settings, want nothing", got)
	}
}

// TestFrontendHoldsNoSecret proves neither the command nor its configuration
// reads a secret: the site has none.
func TestFrontendHoldsNoSecret(t *testing.T) {
	forbidden := regexp.MustCompile(`SecretOrFile|_FILE"|_KEY"|_TOKEN"|_PASSWORD"|SMTP_`)
	for _, dir := range []string{".", "../../internal/frontendconfig"} {
		entries, err := os.ReadDir(dir)
		if err != nil {
			t.Fatal(err)
		}
		for _, e := range entries {
			if !strings.HasSuffix(e.Name(), ".go") || strings.HasSuffix(e.Name(), "_test.go") {
				continue
			}
			src, err := os.ReadFile(dir + "/" + e.Name())
			if err != nil {
				t.Fatal(err)
			}
			if m := forbidden.Find(src); m != nil {
				t.Errorf("%s/%s reads %q", dir, e.Name(), m)
			}
		}
	}
}

// TestThemeColorsMatchTheTheme proves the two browser bar colours are the two
// ends of --color-bg in the theme and that the pages carry both tags.
func TestThemeColorsMatchTheTheme(t *testing.T) {
	css, err := os.ReadFile("../../web/src/theme/gitcd.css")
	if err != nil {
		t.Fatal(err)
	}
	m := regexp.MustCompile(`--color-bg:\s*light-dark\(\s*(#[0-9a-fA-F]{6})\s*,\s*(#[0-9a-fA-F]{6})\s*\)`).FindSubmatch(css)
	if m == nil {
		t.Fatal("gitcd.css declares no --color-bg as light-dark(<hex>, <hex>)")
	}
	if string(m[1]) != themeColorLight || string(m[2]) != themeColorDark {
		t.Errorf("theme colours %s/%s, want the theme's %s/%s", themeColorLight, themeColorDark, m[1], m[2])
	}
	page := visit(t, server(t, nil, options{}).Handler(), "/de/", nil).Body.String()
	for _, tag := range []string{
		`<meta name="theme-color" content="` + themeColorLight + `" media="(prefers-color-scheme: light)">`,
		`<meta name="theme-color" content="` + themeColorDark + `" media="(prefers-color-scheme: dark)">`,
	} {
		if !strings.Contains(page, tag) {
			t.Errorf("page lacks %s", tag)
		}
	}
}
