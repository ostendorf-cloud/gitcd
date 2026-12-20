// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

import { defineConfig, devices } from '@playwright/test'

// The suite runs against a file server that serves the build with the placeholders of the image,
// as the container does: `scripts/site_server.py` reads the settings of the base image
// (STATIC_SERVER_*) and writes the values into the files when it starts. `task check:site-e2e`
// builds the site first.
const port = 4273
// A second server for the same build with no setting at all: no legal link, no documentation link, no source link.
const barePort = 4274

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  use: { trace: 'off' },
  projects: [
    {
      name: 'chromium',
      testIgnore: '**/bare.spec.ts',
      use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${port}` },
    },
    {
      name: 'bare',
      testMatch: '**/bare.spec.ts',
      use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${barePort}` },
    },
  ],
  webServer: [
    {
      command: 'python ../../scripts/site_server.py',
      url: `http://127.0.0.1:${port}/en-US`,
      reuseExistingServer: false,
      env: {
        STATIC_SERVER_DIR: '.output/public',
        STATIC_SERVER_MANIFEST: '../../build/site/static-server.yaml',
        STATIC_SERVER_LISTEN_ADDR: `127.0.0.1:${port}`,
        STATIC_SERVER_PUBLIC_URL: `http://127.0.0.1:${port}`,
        STATIC_SERVER_VAR_REPOSITORY_URL: 'https://github.com/example/site',
        STATIC_SERVER_VAR_DOCS_URL: 'https://docs.example.com',
        STATIC_SERVER_VAR_IMPRINT_URL: 'https://legal.example.com/imprint',
        STATIC_SERVER_VAR_PRIVACY_URL: 'https://legal.example.com/privacy',
      },
    },
    {
      command: 'python ../../scripts/site_server.py',
      url: `http://127.0.0.1:${barePort}/en-US`,
      reuseExistingServer: false,
      env: {
        STATIC_SERVER_DIR: '.output/public',
        STATIC_SERVER_MANIFEST: '../../build/site/static-server.yaml',
        STATIC_SERVER_LISTEN_ADDR: `127.0.0.1:${barePort}`,
        STATIC_SERVER_PUBLIC_URL: `http://127.0.0.1:${barePort}`,
        // An empty value removes the link that the image has by default.
        STATIC_SERVER_VAR_REPOSITORY_URL: '',
        STATIC_SERVER_VAR_DOCS_URL: '',
      },
    },
  ],
})
