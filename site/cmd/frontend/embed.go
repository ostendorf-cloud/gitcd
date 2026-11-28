// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

package main

import "embed"

// distFS is the frontend build: Vite's output, with the prerendered pages,
// the 404 page per language and sitemap.xml written into it by "task
// site:web:prerender". It is govue's frontend build layout. embed resolves
// relative to this file, which is why the directory sits under cmd/.
// "all:" keeps the .gitkeep that lets a fresh checkout compile, and an
// empty build then fails at start, in frontend.New, not at compile time.
//
//go:embed all:dist
var distFS embed.FS
