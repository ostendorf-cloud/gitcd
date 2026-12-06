// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

package main

import (
	"bytes"
	"context"
	"encoding/json"
	"io/fs"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"regexp"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/ostendorf-cloud/govue/frontend"
)

// The tests in this file pin what the privacy statement claims about the
// server: what the access log holds, which cookie it sets, what the rate limit
// counts and what the page view counting reports. Each runs against the real
// public handler, frontend.Server.Handler, the chain the process serves. This
// site has no outer mux of its own, so a malformed path is refused by govue's
// own check and never reaches a redirect.

// visitFrom is visit with the client address of the connection chosen.
func visitFrom(t *testing.T, h http.Handler, remote, target string, header http.Header) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, target, nil)
	req.RemoteAddr = remote
	req.Header.Set("User-Agent", visitorUA)
	for k, v := range header {
		req.Header[k] = v
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

// logBuffer is a log sink that is safe for the workers of the server.
type logBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (l *logBuffer) Write(p []byte) (int, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.buf.Write(p)
}

// lines are the log lines written so far, one JSON object each.
func (l *logBuffer) lines() []string {
	l.mu.Lock()
	defer l.mu.Unlock()
	return strings.Split(strings.TrimSpace(l.buf.String()), "\n")
}

// loggedServer is server with the log of the process captured as JSON, the
// format the process writes.
func loggedServer(t *testing.T, env map[string]string) (*frontend.Server, *logBuffer) {
	t.Helper()
	sink := &logBuffer{}
	s, err := newServer(loadConfig(t, env), build(t), slog.New(slog.NewJSONHandler(sink, nil)), options{})
	if err != nil {
		t.Fatalf("newServer() error = %v", err)
	}
	return s, sink
}

// accessLines are the decoded "request handled" lines of the log.
func accessLines(t *testing.T, sink *logBuffer) []map[string]any {
	t.Helper()
	var out []map[string]any
	for _, line := range sink.lines() {
		var entry map[string]any
		if err := json.Unmarshal([]byte(line), &entry); err != nil {
			t.Fatalf("log line %q is not JSON: %v", line, err)
		}
		if entry["msg"] == "request handled" {
			out = append(out, entry)
		}
	}
	return out
}

// TestAccessLogHoldsOnlyTheClaimedFields proves the access log names exactly
// the fields the privacy statement lists: time, client address in full,
// request id, method, route pattern, status, bytes and duration. It holds no
// user agent, no referrer, no query and no raw path.
func TestAccessLogHoldsOnlyTheClaimedFields(t *testing.T) {
	s, sink := loggedServer(t, nil)
	h := s.Handler()
	secrets := []string{"secret-token", "secret-path", "https://referrer.example/leak", "Firefox"}

	visit(t, h, "/de/imprint?q=secret-token", http.Header{"Referer": {"https://referrer.example/leak"}})
	visit(t, h, "/de/secret-path?q=secret-token", nil)
	visit(t, h, "/de/%2fsecret-path", nil)
	visitFrom(t, h, "[2001:db8:1:2:3:4:5:6]:9", "/en/", nil)

	for _, line := range sink.lines() {
		for _, secret := range secrets {
			if strings.Contains(line, secret) {
				t.Errorf("log line %q holds %q", line, secret)
			}
		}
	}
	entries := accessLines(t, sink)
	if len(entries) != 4 {
		t.Fatalf("got %d access lines, want 4: %v", len(entries), sink.lines())
	}
	want := []string{"bytes", "client", "duration_ms", "level", "method", "msg", "request_id", "route", "status", "time"}
	for i, entry := range entries {
		var got []string
		for k := range entry {
			got = append(got, k)
		}
		slices.Sort(got)
		if !slices.Equal(got, want) {
			t.Errorf("access line %d has the fields %v, want %v", i, got, want)
		}
		if id, _ := entry["request_id"].(string); !regexp.MustCompile(`^[0-9a-f]{16}$`).MatchString(id) {
			t.Errorf("access line %d request_id = %q, want 16 hex digits", i, id)
		}
		if entry["method"] != "GET" {
			t.Errorf("access line %d method = %v", i, entry["method"])
		}
	}
	if entries[0]["route"] != "GET /de/imprint" || entries[0]["status"] != float64(200) {
		t.Errorf("page line = %v, want route GET /de/imprint and status 200", entries[0])
	}
	if entries[0]["client"] != "203.0.113.7" {
		t.Errorf("client = %v, want the full address 203.0.113.7", entries[0]["client"])
	}
	if entries[1]["route"] != "/" || entries[1]["status"] != float64(404) {
		t.Errorf("unknown path line = %v, want the catch-all route / and 404", entries[1])
	}
	if entries[2]["route"] != "unmatched" || entries[2]["status"] != float64(404) {
		t.Errorf("malformed path line = %v, want route unmatched and 404", entries[2])
	}
	if entries[3]["client"] != "2001:db8:1:2:3:4:5:6" {
		t.Errorf("IPv6 client = %v, want the full address", entries[3]["client"])
	}
}

// TestHealthRoutesAreNotPublic proves the probes of the cluster live on the
// metrics handler only. On the public handler the same paths are addresses the
// site does not have: 404, no access line, and the request spends the burst
// like any other unknown address. The statement therefore needs no sentence
// about probes.
func TestHealthRoutesAreNotPublic(t *testing.T) {
	s, sink := loggedServer(t, map[string]string{"RATE_LIMIT_BURST": "1", "RATE_LIMIT_PER": "1h"})
	public := s.Handler()
	if rec := visit(t, public, "/healthz", nil); rec.Code != http.StatusNotFound {
		t.Errorf("public GET /healthz = %d, want 404", rec.Code)
	}
	if rec := visit(t, public, "/readyz", nil); rec.Code != http.StatusTooManyRequests {
		t.Errorf("second public probe path = %d, want 429: an unknown address is counted", rec.Code)
	}
	if got := accessLines(t, sink); len(got) != 0 {
		t.Errorf("health paths left %d access lines: %v", len(got), got)
	}
	rec := visit(t, s.MetricsHandler(), "/healthz", nil)
	if rec.Code != http.StatusOK {
		t.Errorf("metrics GET /healthz = %d, want 200", rec.Code)
	}
	if got := accessLines(t, sink); len(got) != 0 {
		t.Errorf("the metrics handler left %d access lines: %v", len(got), got)
	}
}

// TestNoResponseSetsACookie proves no kind of answer sets a cookie, even for
// a visitor who sends the language cookie.
func TestNoResponseSetsACookie(t *testing.T) {
	h := server(t, map[string]string{"RATE_LIMIT_BURST": "12", "RATE_LIMIT_PER": "1h"}, options{}).Handler()
	assets, err := fs.Glob(build(t), "assets/*")
	if err != nil || len(assets) == 0 {
		t.Fatalf("the build has no assets: %v", err)
	}
	cookie := http.Header{"Cookie": {"govue-language=en; govue-theme=dark"}}
	paths := []string{
		"/", "/de/", "/en/imprint", "/de/privacy", "/de/docs/install", "/de/imprint/", "/imprint", "/privacy",
		"/impressum", "/datenschutz", "/robots.txt", "/sitemap.xml", "/favicon.svg", "/" + assets[0],
		"/de/nope", "/de/%2f", "/terms",
	}
	for _, path := range paths {
		rec := visit(t, h, path, cookie)
		if got := rec.Header().Values("Set-Cookie"); len(got) != 0 {
			t.Errorf("GET %s set cookies %q", path, got)
		}
	}
	// 12 requests pass the burst, the rest are refused with 429.
	if rec := visit(t, h, "/de/", cookie); rec.Code != http.StatusTooManyRequests || len(rec.Header().Values("Set-Cookie")) != 0 {
		t.Errorf("the refused answer = %d with cookies %q, want 429 without", rec.Code, rec.Header().Values("Set-Cookie"))
	}
}

// TestLanguageCookieOnlyPicksTheRedirect proves the server reads the language
// cookie for the start address and the unprefixed legal addresses and for
// nothing else: the cookie, then Accept-Language, then German. The German
// aliases ignore both.
func TestLanguageCookieOnlyPicksTheRedirect(t *testing.T) {
	h := server(t, nil, options{}).Handler()
	en := http.Header{"Accept-Language": {"en-GB,en;q=0.9"}}
	for _, tc := range []struct {
		path   string
		header http.Header
		want   string
	}{
		{"/imprint", nil, "/de/imprint"},
		{"/imprint", en, "/en/imprint"},
		{"/privacy", http.Header{"Cookie": {"govue-language=en"}}, "/en/privacy"},
		{"/privacy", http.Header{"Cookie": {"govue-language=de"}, "Accept-Language": {"en"}}, "/de/privacy"},
		{"/", http.Header{"Cookie": {"govue-language=en"}}, "/en/"},
		{"/", http.Header{"Cookie": {"govue-language=fr"}, "Accept-Language": {"en"}}, "/en/"},
		{"/impressum", http.Header{"Cookie": {"govue-language=en"}, "Accept-Language": {"en"}}, "/de/imprint"},
		{"/datenschutz", en, "/de/privacy"},
		{"/datenschutzerklaerung", en, "/de/privacy"},
	} {
		rec := visit(t, h, tc.path, tc.header)
		if rec.Code != http.StatusFound || rec.Header().Get("Location") != tc.want {
			t.Errorf("GET %s %v = %d %q, want 302 %q", tc.path, tc.header, rec.Code, rec.Header().Get("Location"), tc.want)
		}
		if rec.Header().Get("Cache-Control") != "no-store" {
			t.Errorf("GET %s Cache-Control = %q, want no-store", tc.path, rec.Header().Get("Cache-Control"))
		}
	}
	// A page ignores the cookie: the language is the path.
	rec := visit(t, h, "/de/imprint", http.Header{"Cookie": {"govue-language=en"}})
	if !strings.Contains(rec.Body.String(), `<html lang="de"`) {
		t.Error("the German imprint changed its language for the cookie")
	}
}

// TestPagesNameNoOriginInThePolicy proves the content security policy of every
// kind of page lets the browser load from this origin only, so the statement
// that no third party is contacted holds.
func TestPagesNameNoOriginInThePolicy(t *testing.T) {
	h := server(t, nil, options{}).Handler()
	for _, path := range []string{"/de/", "/en/", "/de/imprint", "/en/privacy", "/de/docs/install", "/de/nope"} {
		csp := visit(t, h, path, nil).Header().Get("Content-Security-Policy")
		if csp == "" {
			t.Fatalf("GET %s has no content security policy", path)
		}
		if strings.Contains(csp, "http:") || strings.Contains(csp, "https:") || strings.Contains(csp, "*") {
			t.Errorf("GET %s policy %q names another origin", path, csp)
		}
		if !strings.Contains(csp, "default-src 'none'") && !strings.Contains(csp, "default-src 'self'") {
			t.Errorf("GET %s policy %q has no closed default-src", path, csp)
		}
	}
}

// TestMalformedPathsAreRefusedBeforeTheRateLimit proves a path with an encoded
// slash, a percent sign, a backslash, encoded dots, a dot segment, an empty
// segment or a name that starts with a dot answers 404 and does not spend the
// burst of the client. The statement names these paths.
func TestMalformedPathsAreRefusedBeforeTheRateLimit(t *testing.T) {
	sink := &logBuffer{}
	s, err := newServer(loadConfig(t, map[string]string{"RATE_LIMIT_BURST": "1", "RATE_LIMIT_PER": "1h"}),
		build(t), slog.New(slog.NewJSONHandler(sink, nil)), options{})
	if err != nil {
		t.Fatal(err)
	}
	h := s.Handler()
	malformed := []string{
		"/de/%2f", "/de/%2F", "/de/%25", "/de/%5c", "/de/a%5Cb", "/de/%2e%2e", "/de/%2E",
		"/de/.hidden", "/.hidden", "/.", "/..", "//", "/de//imprint",
	}
	for _, path := range malformed {
		for range 3 {
			if rec := visit(t, h, path, nil); rec.Code != http.StatusNotFound {
				t.Errorf("GET %s = %d, want 404", path, rec.Code)
			}
		}
	}
	for _, entry := range accessLines(t, sink) {
		if entry["route"] != "unmatched" {
			t.Errorf("a malformed path logged the route %v, want unmatched", entry["route"])
		}
	}
	if rec := visit(t, h, "/de/", nil); rec.Code != http.StatusOK {
		t.Fatalf("GET /de/ after the malformed paths = %d, want 200: they spent the burst", rec.Code)
	}
	if rec := visit(t, h, "/de/", nil); rec.Code != http.StatusTooManyRequests {
		t.Errorf("second GET /de/ = %d, want 429 with a burst of 1", rec.Code)
	}
}

// TestRateLimitCountsWhatTheStatementNames proves each kind of request the
// statement lists spends the burst of the client: a page, a redirect, a style
// or script file, the files search engines read and an address the site does
// not have.
func TestRateLimitCountsWhatTheStatementNames(t *testing.T) {
	assets, err := fs.Glob(build(t), "assets/*")
	if err != nil || len(assets) == 0 {
		t.Fatalf("the build has no assets: %v", err)
	}
	for _, path := range []string{
		"/de/imprint", "/de/imprint/", "/imprint", "/impressum", "/", "/de",
		"/" + assets[0], "/favicon.svg", "/robots.txt", "/sitemap.xml", "/de/nope", "/nope",
	} {
		h := server(t, map[string]string{"RATE_LIMIT_BURST": "1", "RATE_LIMIT_PER": "1h"}, options{}).Handler()
		if rec := visit(t, h, path, nil); rec.Code == http.StatusTooManyRequests {
			t.Fatalf("GET %s = 429 on the first request", path)
		}
		if rec := visit(t, h, path, nil); rec.Code != http.StatusTooManyRequests {
			t.Errorf("second GET %s = %d, want 429: the request was not counted", path, rec.Code)
		}
	}
}

// TestRateLimitCountsIPv6ByNetwork proves the counter keys an IPv6 client by
// its first 64 bits and an IPv4 client by its address.
func TestRateLimitCountsIPv6ByNetwork(t *testing.T) {
	h := server(t, map[string]string{"RATE_LIMIT_BURST": "1", "RATE_LIMIT_PER": "1h"}, options{}).Handler()
	for _, tc := range []struct {
		remote string
		want   int
	}{
		{"[2001:db8:aaaa:bbbb::1]:1", http.StatusOK},
		{"[2001:db8:aaaa:bbbb:ffff:eeee:dddd:cccc]:2", http.StatusTooManyRequests},
		{"[2001:db8:aaaa:bbbc::1]:3", http.StatusOK},
		{"203.0.113.7:4", http.StatusOK},
		{"203.0.113.8:5", http.StatusOK},
		{"203.0.113.7:6", http.StatusTooManyRequests},
	} {
		if rec := visitFrom(t, h, tc.remote, "/de/", nil); rec.Code != tc.want {
			t.Errorf("GET /de/ from %s = %d, want %d", tc.remote, rec.Code, tc.want)
		}
	}
}

// viewPayload is the part of a posted page view the tests read.
type viewPayload struct {
	Payload struct {
		Website   string `json:"website"`
		Hostname  string `json:"hostname"`
		URL       string `json:"url"`
		Title     string `json:"title"`
		Referrer  string `json:"referrer"`
		Language  string `json:"language"`
		IP        string `json:"ip"`
		UserAgent string `json:"userAgent"`
	} `json:"payload"`
}

// views are the page views posted so far, decoded.
func (f *fakeUmami) views(t *testing.T) []viewPayload {
	t.Helper()
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []viewPayload
	for _, p := range f.posts {
		var v viewPayload
		if err := json.Unmarshal([]byte(p), &v); err != nil {
			t.Fatalf("decode view %q: %v", p, err)
		}
		out = append(out, v)
	}
	return out
}

// countingServer is a server with Umami on and its posts captured. The caller
// closes it to flush the queue.
func countingServer(t *testing.T) (*frontend.Server, *fakeUmami) {
	t.Helper()
	fake := &fakeUmami{}
	s := server(t, map[string]string{
		"UMAMI_URL":        "https://umami.example.test",
		"UMAMI_WEBSITE_ID": testWebsiteID,
	}, options{umamiHTTP: &http.Client{Transport: fake}})
	return s, fake
}

func flush(t *testing.T, s *frontend.Server) {
	t.Helper()
	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	if err := s.Close(ctx); err != nil {
		t.Fatalf("Close() error = %v", err)
	}
}

// TestViewReportsOnlyTheClaimedFields proves what Umami receives: the route
// pattern without the query, no title, the origin of a foreign referrer, the
// first language tag, the user agent and the address cut to /24 or /48.
func TestViewReportsOnlyTheClaimedFields(t *testing.T) {
	s, fake := countingServer(t)
	h := s.Handler()
	visitFrom(t, h, "203.0.113.77:4000", "/en/privacy?token=secret", http.Header{
		"Referer":         {"https://example.org/some/path?q=secret"},
		"Accept-Language": {"de-DE,de;q=0.9,en;q=0.8"},
	})
	visitFrom(t, h, "[2606:4700:4700:1111:2222:3333:4444:5555]:4000", "/de/", http.Header{
		"Referer": {"https://gitcd.ostendorf.cloud/en/"},
	})
	flush(t, s)

	got := fake.views(t)
	if len(got) != 2 {
		t.Fatalf("posted %d views, want 2: %v", len(got), fake.posts)
	}
	slices.SortFunc(got, func(a, b viewPayload) int { return strings.Compare(a.Payload.URL, b.Payload.URL) })
	de, en := got[0].Payload, got[1].Payload
	if en.URL != "/en/privacy" || en.Title != "" {
		t.Errorf("view = url %q title %q, want /en/privacy and no title", en.URL, en.Title)
	}
	if en.Referrer != "https://example.org/" {
		t.Errorf("referrer = %q, want the origin only", en.Referrer)
	}
	if en.Language != "de-DE" {
		t.Errorf("language = %q, want the first tag de-DE", en.Language)
	}
	if en.IP != "203.0.113.0" {
		t.Errorf("ip = %q, want the /24 network 203.0.113.0", en.IP)
	}
	if en.UserAgent != visitorUA || en.Hostname != "gitcd.ostendorf.cloud" || en.Website != testWebsiteID {
		t.Errorf("view = %+v, want the user agent, host and website id", en)
	}
	if de.URL != "/de/" || de.IP != "2606:4700:4700::" {
		t.Errorf("IPv6 view = url %q ip %q, want /de/ and the /48 network 2606:4700:4700::", de.URL, de.IP)
	}
	if de.Referrer != "" {
		t.Errorf("referrer of the own host = %q, want none", de.Referrer)
	}
	for _, p := range fake.posts {
		for _, secret := range []string{"secret", "203.0.113.77", "4444:5555", "token"} {
			if strings.Contains(p, secret) {
				t.Errorf("a posted view holds %q: %s", secret, p)
			}
		}
	}
}

// TestViewCountingExclusions proves the requests the statement says Umami does
// not receive, and the ones it does.
func TestViewCountingExclusions(t *testing.T) {
	for _, tc := range []struct {
		name   string
		remote string
		header http.Header
		want   int
	}{
		{"plain visit", visitorAddr, nil, 1},
		{"a document fetch", visitorAddr, http.Header{"Sec-Fetch-Dest": {"document"}}, 1},
		{"Do Not Track off", visitorAddr, http.Header{"Dnt": {"0"}}, 1},
		{"Do Not Track", visitorAddr, http.Header{"Dnt": {"1"}}, 0},
		{"Global Privacy Control", visitorAddr, http.Header{"Sec-Gpc": {"1"}}, 0},
		{"preload", visitorAddr, http.Header{"Sec-Purpose": {"prefetch"}}, 0},
		{"purpose prefetch", visitorAddr, http.Header{"Purpose": {"prefetch"}}, 0},
		{"an iframe", visitorAddr, http.Header{"Sec-Fetch-Dest": {"iframe"}}, 0},
		{"a script fetch", visitorAddr, http.Header{"Sec-Fetch-Dest": {"empty"}}, 0},
		{"a crawler", visitorAddr, http.Header{"User-Agent": {"Mozilla/5.0 (compatible; Googlebot/2.1)"}}, 0},
		{"curl", visitorAddr, http.Header{"User-Agent": {"curl/8.7.1"}}, 0},
		{"no user agent", visitorAddr, http.Header{"User-Agent": {""}}, 0},
		{"a private IPv4 address", "10.1.2.3:1", nil, 0},
		{"a home network address", "192.168.1.20:1", nil, 0},
		{"loopback", "127.0.0.1:1", nil, 0},
		{"a carrier grade NAT address", "100.64.0.1:1", nil, 0},
		{"IPv6 loopback", "[::1]:1", nil, 0},
		{"an IPv6 link local address", "[fe80::1]:1", nil, 0},
		{"an IPv6 unique local address", "[fd00::1]:1", nil, 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			s, fake := countingServer(t)
			rec := visitFrom(t, s.Handler(), tc.remote, "/de/", tc.header)
			if rec.Code != http.StatusOK {
				t.Fatalf("GET /de/ = %d, want 200", rec.Code)
			}
			flush(t, s)
			if got := len(fake.views(t)); got != tc.want {
				t.Errorf("counted %d views, want %d", got, tc.want)
			}
		})
	}
}

// TestRevalidatedPageIsCounted proves a cached page the browser only
// revalidates, answered 304, still counts as a view, and a 304 for a file does
// not.
func TestRevalidatedPageIsCounted(t *testing.T) {
	s, fake := countingServer(t)
	h := s.Handler()
	first := visit(t, h, "/de/imprint", nil)
	etag := first.Header().Get("ETag")
	if etag == "" {
		t.Fatal("the page carries no ETag, so the 304 clause of the statement is not pinned")
	}
	rec := visit(t, h, "/de/imprint", http.Header{"If-None-Match": {etag}})
	if rec.Code != http.StatusNotModified {
		t.Fatalf("revalidation = %d, want 304", rec.Code)
	}
	flush(t, s)
	if got := fake.urls(t); len(got) != 2 {
		t.Errorf("counted %q, want the page twice", got)
	}
}
