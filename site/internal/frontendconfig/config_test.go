// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

package frontendconfig

import (
	"errors"
	"fmt"
	"maps"
	"strings"
	"testing"
	"time"

	"github.com/ostendorf-cloud/govue/operator"
)

// operatorEnv holds the five required operator variables with obviously
// invented values: a reserved example domain and a street that does not
// exist. They are test data, not a fact about anyone.
var operatorEnv = map[string]string{
	"OPERATOR_NAME":        "Example Operator",
	"OPERATOR_STREET":      "Example Street 1",
	"OPERATOR_POSTAL_CODE": "12345",
	"OPERATOR_CITY":        "Example City",
	"OPERATOR_EMAIL":       "contact@example.com",
}

// env reads values and the required operator variables, so a test that is not
// about the operator still loads. A key in values wins.
func env(values map[string]string) func(string) string {
	merged := maps.Clone(operatorEnv)
	maps.Copy(merged, values)
	return func(key string) string { return merged[key] }
}

// bareEnv reads exactly values.
func bareEnv(values map[string]string) func(string) string {
	return func(key string) string { return values[key] }
}

func TestLoadDefaults(t *testing.T) {
	cfg, err := Load(env(nil))
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if cfg.ListenAddr != DefaultListenAddr || cfg.AdminListenAddr != DefaultAdminListenAddr {
		t.Errorf("listeners = %q/%q", cfg.ListenAddr, cfg.AdminListenAddr)
	}
	if cfg.SiteURL.String() != DefaultSiteURL {
		t.Errorf("SiteURL = %v", cfg.SiteURL)
	}
	if cfg.RateLimitBurst != DefaultRateLimitBurst || cfg.RateLimitPer != DefaultRateLimitPer {
		t.Errorf("rate limit = %d/%v", cfg.RateLimitBurst, cfg.RateLimitPer)
	}
	if cfg.Umami.Enabled() {
		t.Error("Umami enabled by default")
	}
}

func TestLoadOperator(t *testing.T) {
	cfg, err := Load(env(map[string]string{
		"OPERATOR_COUNTRY": "Germany",
		"OPERATOR_VAT_ID":  "DE000000000",
	}))
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	want := operator.Operator{
		Name:       "Example Operator",
		Street:     "Example Street 1",
		PostalCode: "12345",
		City:       "Example City",
		Email:      "contact@example.com",
		Country:    "Germany",
		VATID:      "DE000000000",
	}
	if cfg.Operator != want {
		t.Errorf("Operator differs from the environment: got %s", cfg.Operator)
	}
}

func TestLoadOperatorRequiredVariables(t *testing.T) {
	for variable := range operatorEnv {
		t.Run(variable, func(t *testing.T) {
			values := maps.Clone(operatorEnv)
			delete(values, variable)
			_, err := Load(bareEnv(values))
			assertFieldError(t, err, variable, operator.ErrRequired)
		})
	}
}

func TestLoadOperatorNamesEveryMissingVariable(t *testing.T) {
	_, err := Load(bareEnv(nil))
	for variable := range operatorEnv {
		assertFieldError(t, err, variable, operator.ErrRequired)
	}
}

func TestLoadOperatorRefusesAPlaceholder(t *testing.T) {
	_, err := Load(env(map[string]string{"OPERATOR_CITY": "[City]"}))
	assertFieldError(t, err, "OPERATOR_CITY", operator.ErrPlaceholder)
}

// TestLoadOperatorErrorHoldsNoValue pins that a refused value never reaches
// the error text, which main prints to stderr.
func TestLoadOperatorErrorHoldsNoValue(t *testing.T) {
	const secretLooking = "very-private-value-without-an-at-sign"
	_, err := Load(env(map[string]string{"OPERATOR_EMAIL": secretLooking}))
	assertFieldError(t, err, "OPERATOR_EMAIL", operator.ErrInvalidEmail)
	if strings.Contains(err.Error(), secretLooking) {
		t.Errorf("error holds the refused value: %v", err)
	}
}

func TestLoadOperatorPrintsNoValue(t *testing.T) {
	cfg, err := Load(env(nil))
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	for _, verb := range []string{"%v", "%+v", "%#v", "%s"} {
		if got := fmt.Sprintf(verb, cfg.Operator); strings.Contains(got, operatorEnv["OPERATOR_NAME"]) {
			t.Errorf("%s prints the operator name: %q", verb, got)
		}
	}
}

// assertFieldError fails unless err holds a FieldError for variable that
// wraps want.
func assertFieldError(t *testing.T, err error, variable string, want error) {
	t.Helper()
	for _, candidate := range unwrapAll(err) {
		var field *operator.FieldError
		if errors.As(candidate, &field) && field.Variable == variable && errors.Is(field, want) {
			return
		}
	}
	t.Errorf("error %v holds no %s refusal of %s", err, want, variable)
}

// unwrapAll flattens the errors.Join tree of err.
func unwrapAll(err error) []error {
	if err == nil {
		return nil
	}
	if joined, ok := err.(interface{ Unwrap() []error }); ok {
		var all []error
		for _, inner := range joined.Unwrap() {
			all = append(all, unwrapAll(inner)...)
		}
		return all
	}
	if inner := errors.Unwrap(err); inner != nil {
		return append([]error{err}, unwrapAll(inner)...)
	}
	return []error{err}
}

// validUmamiWebsiteID is the lowercase UUID shape Umami names a website by.
const validUmamiWebsiteID = "0f1e2d3c-4b5a-4968-8776-655443322110"

func TestLoadUmami(t *testing.T) {
	cfg, err := Load(env(map[string]string{
		"UMAMI_URL":        "http://umami.umami.svc.cluster.local/",
		"UMAMI_WEBSITE_ID": validUmamiWebsiteID,
		"UMAMI_TIMEOUT":    "2s",
	}))
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if !cfg.Umami.Enabled() || cfg.Umami.URL != "http://umami.umami.svc.cluster.local" ||
		cfg.Umami.WebsiteID != validUmamiWebsiteID || cfg.Umami.Timeout != 2*time.Second {
		t.Errorf("Umami = %+v", cfg.Umami)
	}
}

func TestLoadRejectsInvalidUmamiPairs(t *testing.T) {
	for name, values := range map[string]map[string]string{
		"URL alone":       {"UMAMI_URL": "http://umami"},
		"ID alone":        {"UMAMI_WEBSITE_ID": validUmamiWebsiteID},
		"plain http host": {"UMAMI_URL": "http://umami.example.test", "UMAMI_WEBSITE_ID": validUmamiWebsiteID},
	} {
		t.Run(name, func(t *testing.T) {
			_, err := Load(env(values))
			if err == nil || !strings.Contains(err.Error(), "UMAMI_") {
				t.Errorf("Load() error = %v, want one naming the UMAMI_ variable", err)
			}
		})
	}
}

func TestLoadAggregatesEveryProblem(t *testing.T) {
	_, err := Load(env(map[string]string{
		"LOG_LEVEL":       "verbose",
		"TRUSTED_PROXIES": "nope",
		"ADMIN_ADDR":      "",
		"SITE_URL":        "not a url",
	}))
	if err == nil {
		t.Fatal("Load() = nil error")
	}
	for _, want := range []string{"LOG_LEVEL", "TRUSTED_PROXIES", "SITE_URL"} {
		if !strings.Contains(err.Error(), want) {
			t.Errorf("error %q does not name %s", err, want)
		}
	}
}
