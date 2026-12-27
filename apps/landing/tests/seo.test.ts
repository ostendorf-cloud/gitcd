// Copyright 2026 Simon Ostendorf
// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest'
import { ogHeight, ogPath, ogWidth } from '../shared/og'
import { buildHead, robotsTxt, sitemapXml, structuredData } from '../shared/seo'
import { readSettings } from '../shared/settings'

const settings = readSettings({})
const input = { settings, locale: 'de-DE', title: 'Titel', description: 'Beschreibung' }

describe('buildHead', () => {
  it("keeps the legal path in canonical and alternate links without software metadata", () => {
    const head = buildHead({ ...input, path: "/privacy" })
    expect(head.script).toEqual([])
    expect(head.link.map(({ href }) => href)).toEqual([
      "https://gitcd.dev/de-DE/privacy",
      "https://gitcd.dev/en-US/privacy",
      "https://gitcd.dev/de-DE/privacy",
      "https://gitcd.dev/en-US/privacy",
    ])
  })

  it('names the canonical address of the locale', () => {
    const { link } = buildHead(input)
    expect(link).toContainEqual({ rel: 'canonical', href: 'https://gitcd.dev/de-DE' })
  })

  it('lists every language and a default as alternates', () => {
    const { link } = buildHead(input)
    expect(link.filter((item) => item.rel === 'alternate')).toEqual([
      { rel: 'alternate', hreflang: 'en-US', href: 'https://gitcd.dev/en-US' },
      { rel: 'alternate', hreflang: 'de-DE', href: 'https://gitcd.dev/de-DE' },
      { rel: 'alternate', hreflang: 'x-default', href: 'https://gitcd.dev/en-US' },
    ])
  })

  it('sets the language, the title and the Open Graph tags', () => {
    const head = buildHead(input)
    expect(head.htmlAttrs).toEqual({ lang: 'de-DE' })
    expect(head.title).toBe('Titel')
    expect(head.meta).toContainEqual({ name: 'description', content: 'Beschreibung' })
    expect(head.meta).toContainEqual({ property: 'og:locale', content: 'de_DE' })
    expect(head.meta).toContainEqual({ property: 'og:locale:alternate', content: 'en_US' })
    expect(head.meta).toContainEqual({ property: 'og:url', content: 'https://gitcd.dev/de-DE' })
  })

  it('adds the picture of the preview only when there is one', () => {
    expect(buildHead(input).meta.some((item) => 'property' in item && item.property === 'og:image')).toBe(
      false,
    )
    const withImage = buildHead({
      ...input,
      image: { url: 'https://gitcd.dev/a.webp', width: 1280, height: 800, alt: 'Alt' },
    })
    expect(withImage.meta).toContainEqual({ property: 'og:image', content: 'https://gitcd.dev/a.webp' })
    expect(withImage.meta).toContainEqual({ name: 'twitter:card', content: 'summary_large_image' })
  })
})

describe('structured data', () => {
  const image = { url: 'https://gitcd.dev/og/og-de-DE.png', width: 1200, height: 630, alt: 'Alt' }

  it('is one data block with the program and its source code, with absolute addresses', () => {
    const { script } = buildHead({ ...input, image })
    expect(script).toHaveLength(1)
    expect(script[0]!.type).toBe('application/ld+json')
    const data = JSON.parse(script[0]!.innerHTML)
    expect(data['@context']).toBe('https://schema.org')
    const [software, source] = data['@graph']
    expect(software).toMatchObject({
      '@type': 'SoftwareApplication',
      name: 'gitcd',
      description: 'Beschreibung',
      url: 'https://gitcd.dev/de-DE',
      inLanguage: 'de-DE',
      operatingSystem: 'Linux, macOS, Windows',
      license: 'https://www.apache.org/licenses/LICENSE-2.0',
      image: image.url,
    })
    expect(source).toMatchObject({
      '@type': 'SoftwareSourceCode',
      codeRepository: 'https://github.com/ostendorf-cloud/gitcd',
      license: 'https://www.apache.org/licenses/LICENSE-2.0',
    })
  })

  it('has one identifier for each language, so two languages are no one entity with two addresses', () => {
    const ids = (locale: string) =>
      (JSON.parse(structuredData({ ...input, locale }))['@graph'] as { '@id': string }[]).map((item) => item['@id'])
    const [english, german] = [ids('en-US'), ids('de-DE')]
    for (const [index, id] of english.entries()) {
      expect(id).toContain('/en-US#')
      expect(german[index]).not.toBe(id)
    }
  })

  it('names no organization, no rating and no price', () => {
    expect(structuredData(input)).not.toMatch(/Organization|aggregateRating|review|offers|price/)
  })

  it('follows the base path of the site', () => {
    const below = readSettings({ SITE_URL: 'https://gitcd.dev/site' })
    expect(structuredData({ ...input, settings: below })).toContain('"url":"https://gitcd.dev/site/de-DE"')
  })

  it('cannot end the script element', () => {
    const text = structuredData({ ...input, description: 'a </script><b>' })
    expect(text).not.toContain('<')
    expect(JSON.parse(text)['@graph'][0].description).toBe('a </script><b>')
  })
})

describe('robotsTxt and sitemapXml', () => {
  it('points robots.txt to the sitemap of the site', () => {
    expect(robotsTxt(settings)).toContain('Sitemap: https://gitcd.dev/sitemap.xml')
  })

  it('disallows nothing and names no other sitemap', () => {
    const text = robotsTxt(settings)
    expect(text).not.toContain('Disallow')
    expect(text.match(/^Sitemap:/gm)).toHaveLength(1)
  })

  it('lists each page once with the alternates', () => {
    const xml = sitemapXml(settings)
    expect(xml.split('<url>')).toHaveLength(7)
    expect(xml).toContain('<loc>https://gitcd.dev/de-DE</loc>')
    expect(xml).toContain("<loc>https://gitcd.dev/en-US/privacy</loc>")
    expect(xml).toContain("<loc>https://gitcd.dev/de-DE/imprint</loc>")
    expect(xml).toContain('hreflang="x-default" href="https://gitcd.dev/en-US"')
  })

  it('follows another address of the site', () => {
    const other = readSettings({ SITE_URL: 'https://preview.example.org' })
    expect(sitemapXml(other)).toContain('<loc>https://preview.example.org/en-US</loc>')
  })
})

describe('the picture of the preview', () => {
  it('is one file for each language at 1200 by 630 pixels', () => {
    expect(ogPath('en-US')).toBe('/og/og-en-US.png')
    expect(ogPath('de-DE')).toBe('/og/og-de-DE.png')
    expect([ogWidth, ogHeight]).toEqual([1200, 630])
  })
})
