// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

package main

import (
	"encoding/json"
	"html"
	"log/slog"
	"net/http"
	"regexp"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/ostendorf-cloud/govue/operator"
)

var operatorTag = regexp.MustCompile(`<meta name="operator" content="([^"]*)"`)

// TestLegalPagesCarryTheOperator proves the server writes the operator of the
// deployment into the imprint and the privacy page of both languages, as the
// JSON the client reads, and leaves the placeholder nowhere.
func TestLegalPagesCarryTheOperator(t *testing.T) {
	env := map[string]string{
		"OPERATOR_PHONE":   "+49 30 0000000",
		"OPERATOR_VAT_ID":  "DE000000000",
		"OPERATOR_COUNTRY": "Germany",
	}
	h := server(t, env, options{}).Handler()
	for _, path := range []string{"/de/imprint", "/en/imprint", "/de/privacy", "/en/privacy"} {
		rec := visit(t, h, path, nil)
		if rec.Code != http.StatusOK {
			t.Fatalf("GET %s = %d, want 200", path, rec.Code)
		}
		body := rec.Body.String()
		if strings.Contains(body, operatorPlaceholder) {
			t.Errorf("GET %s still holds the placeholder", path)
		}
		m := operatorTag.FindStringSubmatch(body)
		if m == nil {
			t.Fatalf("GET %s has no operator tag", path)
		}
		var got map[string]string
		if err := json.Unmarshal([]byte(html.UnescapeString(m[1])), &got); err != nil {
			t.Fatalf("GET %s operator tag is no JSON: %v", path, err)
		}
		want := map[string]string{
			"name":       "Example Operator",
			"street":     "Example Street 1",
			"postalCode": "12345",
			"city":       "Example City",
			"email":      "contact@example.com",
			"country":    "Germany",
			"phone":      "+49 30 0000000",
			"vatId":      "DE000000000",
		}
		if len(got) != len(want) {
			t.Errorf("GET %s operator = %v, want %v", path, got, want)
		}
		for k, v := range want {
			if got[k] != v {
				t.Errorf("GET %s operator %s = %q, want %q", path, k, got[k], v)
			}
		}
	}
}

// TestLegalPagesNameTheOperatorWithoutScript proves the served HTML of the
// imprint and the privacy page holds the operator as text, so a visitor without
// JavaScript reads it. Nothing here runs a script: the pages are read as bytes.
func TestLegalPagesNameTheOperatorWithoutScript(t *testing.T) {
	allFields := map[string]string{
		"OPERATOR_COUNTRY":             "Germany",
		"OPERATOR_PHONE":               "+49 30 0000000",
		"OPERATOR_REPRESENTATIVE":      "Example Representative",
		"OPERATOR_REGISTER":            "Example court, HRB 0",
		"OPERATOR_VAT_ID":              "DE000000000",
		"OPERATOR_CONTENT_RESPONSIBLE": "Example Editor",
		"OPERATOR_DATA_PROTECTION":     "privacy@example.com",
	}
	required := []string{"Example Operator", "Example Street 1", "12345 Example City", "mailto:contact@example.com"}
	// optional is every fact an optional field adds, by the variable that sets it.
	optional := map[string]struct {
		imprint []string
		privacy []string
	}{
		"OPERATOR_COUNTRY":             {imprint: []string{", Germany"}, privacy: []string{", Germany"}},
		"OPERATOR_PHONE":               {imprint: []string{"+49 30 0000000"}, privacy: []string{"+49 30 0000000"}},
		"OPERATOR_REPRESENTATIVE":      {imprint: []string{"Example Representative"}},
		"OPERATOR_REGISTER":            {imprint: []string{"Example court, HRB 0"}},
		"OPERATOR_VAT_ID":              {imprint: []string{"DE000000000"}},
		"OPERATOR_CONTENT_RESPONSIBLE": {imprint: []string{"Example Editor"}},
		"OPERATOR_DATA_PROTECTION":     {privacy: []string{"privacy@example.com"}},
	}

	for _, tc := range []struct {
		name string
		env  map[string]string
	}{
		{"the five required fields", nil},
		{"every optional field", allFields},
		{"the phone only", map[string]string{"OPERATOR_PHONE": allFields["OPERATOR_PHONE"]}},
		{"the VAT ID and the register", map[string]string{
			"OPERATOR_VAT_ID":   allFields["OPERATOR_VAT_ID"],
			"OPERATOR_REGISTER": allFields["OPERATOR_REGISTER"],
		}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := server(t, tc.env, options{}).Handler()
			for _, page := range []string{"imprint", "privacy"} {
				for _, lang := range languages {
					path := "/" + lang + "/" + page
					rec := visit(t, h, path, nil)
					if rec.Code != http.StatusOK {
						t.Fatalf("GET %s = %d, want 200", path, rec.Code)
					}
					body := rec.Body.String()
					for _, bad := range []string{"__GOVUE_OPERATOR_", operatorPlaceholder, `role="status"`} {
						if strings.Contains(body, bad) {
							t.Errorf("GET %s holds %q", path, bad)
						}
					}
					for _, want := range required {
						if !strings.Contains(body, want) {
							t.Errorf("GET %s lacks %q", path, want)
						}
					}
					for env, facts := range optional {
						list := facts.imprint
						if page == "privacy" {
							list = facts.privacy
						}
						_, set := tc.env[env]
						for _, fact := range list {
							if got := strings.Contains(body, fact); got != set {
								t.Errorf("GET %s contains %q = %v, want %v with %s set = %v", path, fact, got, set, env, set)
							}
						}
					}
				}
			}
		})
	}
}

// TestEditorialBlockFallsBackToTheOperatorName proves the imprint names the
// operator twice while no content responsible person is set, and the person in
// the editorial block once one is.
func TestEditorialBlockFallsBackToTheOperatorName(t *testing.T) {
	for _, tc := range []struct {
		name       string
		env        map[string]string
		wantName   int
		wantPerson int
	}{
		{"none set", nil, 2, 0},
		{"set", map[string]string{"OPERATOR_CONTENT_RESPONSIBLE": "Example Editor"}, 1, 1},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := server(t, tc.env, options{}).Handler()
			for _, lang := range languages {
				body := visit(t, h, "/"+lang+"/imprint", nil).Body.String()
				// The meta tag holds the name once more, as JSON.
				if got := strings.Count(body, "Example Operator") - 1; got != tc.wantName {
					t.Errorf("%s imprint names the operator %d times in the text, want %d", lang, got, tc.wantName)
				}
				inTag := 0
				if tc.wantPerson > 0 {
					inTag = 1
				}
				if got := strings.Count(body, "Example Editor") - inTag; got != tc.wantPerson {
					t.Errorf("%s imprint names the editor %d times in the text, want %d", lang, got, tc.wantPerson)
				}
			}
		})
	}
}

// TestOperatorIsEscapedIntoTheText proves a fact with a quote or an angle
// bracket reaches the page as text and never as markup.
func TestOperatorIsEscapedIntoTheText(t *testing.T) {
	h := server(t, map[string]string{"OPERATOR_NAME": `Example "Operator" <b>`}, options{}).Handler()
	for _, path := range []string{"/de/imprint", "/en/imprint", "/de/privacy", "/en/privacy"} {
		body := visit(t, h, path, nil).Body.String()
		if strings.Contains(body, "<b>") {
			t.Errorf("GET %s holds an unescaped angle bracket from the name", path)
		}
		if !strings.Contains(body, "Example &#34;Operator&#34; &lt;b&gt;") {
			t.Errorf("GET %s lacks the escaped name", path)
		}
	}
}

// TestNewServerRefusesAPageWithoutTokens proves a build whose legal page holds
// the placeholder but no operator token never starts, so no imprint without
// the operator text is served.
func TestNewServerRefusesAPageWithoutTokens(t *testing.T) {
	b := fstest.MapFS{}
	for _, file := range operatorFiles() {
		b[file] = &fstest.MapFile{Data: []byte(`<html><head><meta name="operator" content="` + operatorPlaceholder + `" /></head><body>no tokens</body></html>`)}
	}
	if _, err := newServer(loadConfig(t, nil), b, slog.New(slog.DiscardHandler), options{}); err == nil {
		t.Fatal("newServer() accepted a build whose legal pages hold no operator token")
	}
}

// TestOtherPagesNameNoOperator proves no page but the two legal ones carries
// the operator, or the tag.
func TestOtherPagesNameNoOperator(t *testing.T) {
	h := server(t, nil, options{}).Handler()
	for _, path := range []string{
		"/de/", "/en/", "/de/docs/install", "/en/docs/commands", "/de/docs/examples",
		"/en/docs/configuration", "/nope", "/en/nope",
	} {
		body := visit(t, h, path, nil).Body.String()
		for _, forbidden := range []string{`name="operator"`, operatorPlaceholder, "Example Operator", "contact@example.com"} {
			if strings.Contains(body, forbidden) {
				t.Errorf("GET %s holds %q", path, forbidden)
			}
		}
	}
}

// TestOperatorIsEscapedIntoTheAttribute proves a fact with a quote or an angle
// bracket stays inside the content attribute.
func TestOperatorIsEscapedIntoTheAttribute(t *testing.T) {
	h := server(t, map[string]string{"OPERATOR_NAME": `Example "Operator" <b>`}, options{}).Handler()
	body := visit(t, h, "/en/imprint", nil).Body.String()
	m := operatorTag.FindStringSubmatch(body)
	if m == nil {
		t.Fatal("no operator tag")
	}
	if strings.ContainsAny(m[1], "<>") {
		t.Errorf("operator tag content %q holds an unescaped angle bracket", m[1])
	}
	var got operator.Operator
	if err := json.Unmarshal([]byte(html.UnescapeString(m[1])), &got); err != nil {
		t.Fatalf("operator tag is no JSON: %v", err)
	}
	if got.Name != `Example "Operator" <b>` {
		t.Errorf("operator name = %q, lost on the way", got.Name)
	}
}

// TestNewServerRefusesABuildWithoutTheOperatorPlaceholder proves a build whose
// legal page lacks the placeholder never starts, so no imprint without an
// operator is served.
func TestNewServerRefusesABuildWithoutTheOperatorPlaceholder(t *testing.T) {
	b := fstest.MapFS{}
	for _, file := range operatorFiles() {
		b[file] = &fstest.MapFile{Data: []byte(`<html><head></head><body>no placeholder</body></html>`)}
	}
	if _, err := newServer(loadConfig(t, nil), b, slog.New(slog.DiscardHandler), options{}); err == nil {
		t.Fatal("newServer() accepted a build without the operator placeholder")
	}
	if _, err := newServer(loadConfig(t, nil), fstest.MapFS{}, slog.New(slog.DiscardHandler), options{}); err == nil {
		t.Fatal("newServer() accepted a build without the legal pages")
	}
}

// TestRunStopsWithoutARequiredOperatorVariable proves the start fails before
// any listener opens and names the variable.
func TestRunStopsWithoutARequiredOperatorVariable(t *testing.T) {
	for k, v := range testOperator {
		t.Setenv(k, v)
	}
	t.Setenv("OPERATOR_STREET", "")
	err := run()
	if err == nil {
		t.Fatal("run() started without OPERATOR_STREET")
	}
	if !strings.Contains(err.Error(), "OPERATOR_STREET") {
		t.Errorf("run() error = %v, want it to name OPERATOR_STREET", err)
	}
	for k, v := range testOperator {
		if k != "OPERATOR_STREET" && strings.Contains(err.Error(), v) {
			t.Errorf("run() error holds the value of %s", k)
		}
	}
}
