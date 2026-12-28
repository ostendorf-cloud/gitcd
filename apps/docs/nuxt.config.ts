// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

import { productName } from './brand'

// The address of the site. The build of the image passes a placeholder of static-server
// (build/docs/build.env), and static-server writes the real address into the files.
const siteUrl = process.env.DOCS_SITE_URL || 'https://docs.gitcd.dev'

// The user documentation of gitcd, a static site for docs.gitcd.dev. It extends the
// duxt layer and reads its pages from the docs folder at the root of the repository
// (decisions/0009-docs-on-their-own-host-with-duxt.md). The site has no API reference.
export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  extends: ['@kirchdev/duxt', '@ostendorf-cloud/ui'],
  vite: { define: { 'process.env.APP_VERSION': JSON.stringify(process.env.VERSION?.trim() || 'dev') } },
  // Duxt registers its own shadcn components. Only use the custom components of the UI layer.
  hooks: {
    'components:dirs'(dirs) {
      for (const dir of dirs) {
        if (typeof dir !== 'string' && dir.path.endsWith('/@ostendorf-cloud/ui/app/components')) {
          dir.pattern = 'custom/**/*.vue'
        }
      }
    },
  },
  devtools: { enabled: false },
  telemetry: false,

  // The brand tokens, loaded after the layer.
  css: ['~/assets/css/brand.css'],

  devServer: { host: '127.0.0.1', port: 3300 },

  // The origin of the site: canonical links and the sitemap need it. Without the base address of
  // i18n the canonical link is relative.
  site: { url: siteUrl, name: productName },
  ogImage: { security: { renderTimeout: 120_000 } },
  sitemap: { exclude: ['/', '/de-DE', '/de-DE/'] },
  nitro: { prerender: { routes: ['/', '/de-DE'] } },
  // The layer defaults to en-GB, the English of these pages is en-US.
  i18n: {
    strategy: 'prefix_except_default',
    detectBrowserLanguage: false,
    baseUrl: siteUrl,
    defaultLocale: 'en-US',
  },

  // The links of the footer (app/plugins/legal-links.ts). The image build sets placeholders of
  // static-server (build/docs/build.env), and an empty value means no link.
  runtimeConfig: {
    public: {
      legal: { imprint: process.env.IMPRINT_URL || '', privacyPolicy: process.env.PRIVACY_URL || '' },
    },
  },

  icon: {
    // Never fall back to the Iconify API: an icon that is not in the bundle stays empty.
    fallbackToApi: false,
    // The server renders the icons into the pages. The browser uses the bundle only.
    provider: { server: 'server', client: 'none' },
    // The scan for icon names does not reach docs/ at the root of the repository. So an icon that
    // a page or a folder there names is listed here, unless app.config.ts names it.
    clientBundle: { icons: ['lucide:globe', 'lucide:folder-git-2', 'lucide:settings', 'lucide:terminal'] },
  },

  app: {
    head: {
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    },
  },
})
