// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

package main

import (
	"context"
	"fmt"
	"io/fs"
	"log/slog"
	"net/http"

	"github.com/ostendorf-cloud/govue/analytics"
	"github.com/ostendorf-cloud/govue/clientip"
	"github.com/ostendorf-cloud/govue/frontend"
	"github.com/ostendorf-cloud/govue/language"
	"github.com/ostendorf-cloud/govue/middleware"
	"github.com/ostendorf-cloud/govue/operator"
	"github.com/ostendorf-cloud/govue/ratelimit"

	"github.com/ostendorf-cloud/gitcd/site/internal/frontendconfig"
)

// The browser bar colours, the two ends of the theme's --color-bg in
// web/src/theme/gitcd.css: light first, dark second. govue writes one
// theme-color tag per mode from them. site_test.go reads both back out of the
// theme, so they cannot drift.
const (
	themeColorLight = "#cbd2d9"
	themeColorDark  = "#03060a"
)

// maxRateLimitKeys bounds the client addresses the page rate limiter tracks,
// the bound govue's own example applies.
const maxRateLimitKeys = 100_000

// languages are the site's two, German first as the default. The prerender in
// web/src/entry-server.ts writes the pages of the same two.
var languages = []string{"de", "en"}

// operatorPlaceholder is the content of the operator meta tag in the prerendered
// imprint and privacy pages (web/src/entry-server.ts). Inject replaces it with
// the operator of the deployment, as JSON, once at startup, and
// web/src/lib/operator.ts reads it back.
const operatorPlaceholder = "__GITCD_OPERATOR__"

// operatorFiles are the prerendered pages that carry the operator: the imprint
// and the privacy page of every language. No other page names the operator.
func operatorFiles() []string {
	files := make([]string, 0, 2*len(languages))
	for _, lang := range languages {
		files = append(files, lang+"/imprint/index.html", lang+"/privacy/index.html")
	}
	return files
}

// textOperator is the operator as the text of the legal pages names it. The
// editorial block of the imprint names the content responsible person and, when
// none is set, the operator. Fill has no fallback for a token, so the name
// stands in for the empty field here, as web/src/legal/OperatorAddress.vue does
// in the browser.
func textOperator(o operator.Operator) operator.Operator {
	if o.ContentResponsible == "" {
		o.ContentResponsible = o.Name
	}
	return o
}

// options are what a test replaces: the transport that reaches Umami.
type options struct {
	umamiHTTP *http.Client
}

// newServer builds govue's frontend server from the build and cfg. It counts
// page views when Umami is configured and writes the operator into the legal
// pages. The site has no API, no cookie and no form, so nothing else is wired.
func newServer(cfg frontendconfig.Config, build fs.FS, logger *slog.Logger, o options) (*frontend.Server, error) {
	// Inject and Fill refuse a build that lacks a page, its placeholder or its
	// tokens, so an image that would serve an imprint without an operator never
	// starts. Inject writes the JSON the client reads, Fill the text a visitor
	// without JavaScript reads. The two compose on one file in either order.
	build, err := cfg.Operator.Inject(build, operatorPlaceholder, operatorFiles()...)
	if err != nil {
		return nil, fmt.Errorf("frontend: %w", err)
	}
	build, err = textOperator(cfg.Operator).Fill(build, operatorFiles()...)
	if err != nil {
		return nil, fmt.Errorf("frontend: %w", err)
	}

	resolver := clientip.NewResolver(cfg.TrustedProxies)

	security := middleware.DefaultSecurity()
	if cfg.AllowPlainHTTP {
		// A browser that reached this service over plain HTTP must never be
		// told to upgrade every future visit to HTTPS.
		security.HSTS = 0
	}

	rateLimit, err := middleware.NewRateLimit(middleware.RateLimitConfig{
		Limiter:  ratelimit.New(cfg.RateLimitBurst, cfg.RateLimitPer, maxRateLimitKeys),
		ClientIP: resolver,
	})
	if err != nil {
		return nil, fmt.Errorf("frontend: rate limit: %w", err)
	}

	// The whole client address is never sent: FullIP stays off, so govue masks
	// it. frontend registers the drop counter and closes the client.
	views, err := analytics.New(cfg.Umami, analytics.Options{
		Hostname:   cfg.SiteURL.Hostname(),
		Logger:     logger,
		HTTPClient: o.umamiHTTP,
		ClientIP:   resolver,
	})
	if err != nil {
		return nil, fmt.Errorf("frontend: analytics: %w", err)
	}
	logger.Info("page view counting", "enabled", views.Enabled())
	if views.Enabled() && len(cfg.TrustedProxies) == 0 {
		logger.Warn("page view counting is on but TRUSTED_PROXIES is empty: behind a proxy no view is counted")
	}

	s, err := frontend.New(frontend.Config{
		Build:          build,
		Language:       language.Config{Languages: languages, Default: languages[0]},
		ThemeColor:     themeColorLight,
		ThemeColorDark: themeColorDark,
		Security:       &security,
		ClientIP:       resolver,
		Analytics:      views,
		RateLimit:      rateLimit,
		Logger:         logger,
	})
	if err != nil {
		// Nothing was served, so nothing is queued.
		_ = views.Close(context.Background())
		return nil, err
	}
	return s, nil
}
