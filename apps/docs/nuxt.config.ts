// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

// The user documentation of gitcd, a static site for docs.gitcd.ostendorf.cloud. It extends the
// duxt layer and reads its pages from the docs folder at the root of the repository
// (decisions/0009-docs-on-their-own-host-with-duxt.md). The site has no API reference.
// The address of the site. The build of the image passes a placeholder of static-server
// (build/docs/build.env), and static-server writes the real address into the files.
const siteUrl = process.env.DOCS_SITE_URL || 'https://docs.gitcd.ostendorf.cloud'

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  extends: ['@kirchdev/duxt'],
  devtools: { enabled: false },
  telemetry: false,

  // The brand tokens, loaded after the layer.
  css: ['~/assets/css/brand.css'],

  devServer: { host: '127.0.0.1', port: 3300 },

  // The origin of the site: canonical links and the sitemap need it. Without the base address of
  // i18n the canonical link is relative.
  site: { url: siteUrl, name: 'gitcd' },
  i18n: { baseUrl: siteUrl },

  // Icons come from the bundle of the site, never from the Iconify API.
  icon: { fallbackToApi: false },

  app: {
    head: {
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    },
  },
})
