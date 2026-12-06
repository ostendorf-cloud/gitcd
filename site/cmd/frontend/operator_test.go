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
