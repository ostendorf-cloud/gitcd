// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

// Command frontend serves the pages of gitcd.ostendorf.cloud: the embedded
// Vite build with the prerendered pages written into it, through govue's
// frontend package, on its public listener, and /healthz, /readyz and
// /metrics on a second, administrative listener. It holds no secret and
// serves no API.
package main

import (
	"context"
	"fmt"
	"io/fs"
	"os"
	"os/signal"
	"syscall"

	"github.com/ostendorf-cloud/govue/logging"

	"github.com/ostendorf-cloud/gitcd/site/internal/frontendconfig"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run() error {
	cfg, err := frontendconfig.Load(os.Getenv)
	if err != nil {
		return err
	}
	logger := logging.New(os.Stdout, cfg.LogLevel)

	build, err := fs.Sub(distFS, "dist")
	if err != nil {
		return fmt.Errorf("frontend: %w", err)
	}
	s, err := newServer(cfg, build, logger, options{})
	if err != nil {
		return err
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	// Run drains readiness before shutdown and sends the queued page views
	// once both listeners stopped.
	return s.Run(ctx, cfg.ListenAddr, cfg.AdminListenAddr)
}
