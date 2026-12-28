// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

import { defineConfig } from '@playwright/test'

const address = '127.0.0.1:4276'
const baseURL = `http://${address}`

export default defineConfig({
  testDir: 'e2e-docs',
  outputDir: '../docs/test-results',
  use: { baseURL },
  webServer: {
    command: 'python ../../scripts/site_server.py',
    wait: { stderr: /Serving site on 127\.0\.0\.1:4276/ },
    env: {
      STATIC_SERVER_DIR: '../docs/.output/public',
      STATIC_SERVER_LISTEN_ADDR: address,
      STATIC_SERVER_MANIFEST: '../../build/docs/static-server.yaml',
    },
  },
})
