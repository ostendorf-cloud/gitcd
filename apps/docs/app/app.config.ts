// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

import { productName } from '../brand'

// Everything the theme shows is data. The pages come from the docs folder at the root of the
// repository, German pages from docs/de.
export default defineAppConfig({
  duxt: {
    title: productName,
    organization: { name: productName },
    logo: { src: '/wordmark.svg', srcDark: '/wordmark-dark.svg', alt: productName },
    locales: ['en-US', 'de-DE'],
    sourceOptions: { defaultLocale: 'en-US' },
    sources: [
      {
        path: 'docs',
        locales: ['en-US', { locale: 'de-DE', path: 'docs/de' }],
        // The layer has no list of folders to leave out. The glob of its draft pages is the one
        // exclude a source takes, so it names the concept papers too, which are not user
        // documentation. The layer applies it in a production build, which is what the checks
        // run: the dev server lists them.
        exclude: { drafts: '{**/*.draft.md,concepts/**}' },
        // The build reads no git history, so a build in a container and one in a checkout agree.
        history: false,
      },
    ],
    sections: [
      {
        label: { 'en-US': 'Getting started', 'de-DE': 'Erste Schritte' },
        to: '/getting-started',
        icon: 'lucide:download',
      },
      { label: { 'en-US': 'Guides', 'de-DE': 'Anleitungen' }, to: '/guides', icon: 'lucide:book-open' },
      { label: { 'en-US': 'Reference', 'de-DE': 'Referenz' }, to: '/reference', icon: 'lucide:list' },
    ],
    navigation: [
      { label: { 'en-US': 'Docs', 'de-DE': 'Doku' }, to: '/getting-started', icon: 'lucide:book-open' },
    ],
    links: [
      { label: 'GitHub', to: 'https://github.com/ostendorf-cloud/gitcd', icon: 'lucide:github' },
    ],
    // No tracking: the page feedback row needs a collector, so it is off.
    feedback: false,
  },
})
