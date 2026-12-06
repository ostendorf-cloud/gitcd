import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'

import { files } from './entry-server'
import { OPERATOR_PLACEHOLDER, fieldToken, lineTokens } from './lib/operator'

// The template the build feeds the prerender, read from the package root the
// way "pnpm run test" runs.
const template = readFileSync(join(process.cwd(), 'index.html'), 'utf-8')

let pages: Map<string, string>

beforeAll(async () => {
  const written = await files(template)
  pages = new Map(written.map((file) => [file.path, file.content]))
})

function count(html: string, needle: string): number {
  return html.split(needle).length - 1
}

const PAGE_PATHS = [
  'de/index.html',
  'en/index.html',
  ...['install', 'examples', 'commands', 'configuration'].flatMap((slug) => [
    `de/docs/${slug}/index.html`,
    `en/docs/${slug}/index.html`,
  ]),
  'de/imprint/index.html',
  'en/imprint/index.html',
  'de/privacy/index.html',
  'en/privacy/index.html',
]

describe('the prerendered files', () => {
  it('holds every page in both languages, the 404 pages and the sitemap', () => {
    const want = [...PAGE_PATHS, 'de/404.html', 'en/404.html', 'sitemap.xml'].sort()
    expect([...pages.keys()].sort()).toEqual(want)
  })

  it.each(PAGE_PATHS)('%s has one h1, a title and a description', (path) => {
    const html = pages.get(path) ?? ''
    expect(count(html, '<h1')).toBe(1)
    expect(count(html, '<title>')).toBe(1)
    expect(html).toContain('<meta name="description"')
    expect(html).not.toContain('<!--app-')
  })

  it.each(['de', 'en'])('sets the language of the %s pages', (locale) => {
    for (const path of PAGE_PATHS.filter((p) => p.startsWith(`${locale}/`))) {
      expect(pages.get(path)).toContain(`<html lang="${locale}"`)
    }
    expect(pages.get(`${locale}/404.html`)).toContain(`<html lang="${locale}"`)
  })

  it('names German as the default language in every alternate set', () => {
    for (const path of PAGE_PATHS) {
      expect(pages.get(path)).toMatch(/hreflang="x-default" href="[^"]*\/de\//)
    }
  })

  it('carries the footer with both legal links on every page', () => {
    for (const path of [...PAGE_PATHS, 'de/404.html', 'en/404.html']) {
      const html = pages.get(path) ?? ''
      expect(html, path).toContain('<footer')
      expect(html, path).toMatch(/href="\/(de|en)\/imprint"/)
      expect(html, path).toMatch(/href="\/(de|en)\/privacy"/)
    }
  })

  it('links to no terms page and no dispute resolution', () => {
    for (const [path, html] of pages) {
      expect(html, path).not.toMatch(/\/(terms|agb)\b/)
      expect(html.toLowerCase(), path).not.toContain('streitbeilegung')
      expect(html.toLowerCase(), path).not.toContain('dispute resolution')
    }
    expect(pages.get('sitemap.xml')).not.toMatch(/terms|agb/)
  })

  it('lists the pages of both languages in the sitemap', () => {
    const sitemap = pages.get('sitemap.xml') ?? ''
    expect(sitemap).toContain('https://gitcd.ostendorf.cloud/de/docs/install')
    expect(sitemap).toContain('https://gitcd.ostendorf.cloud/en/privacy')
  })

  it('puts the repository documentation on the page it belongs to', () => {
    expect(pages.get('en/docs/commands/index.html')).toContain('shell-init')
    expect(pages.get('en/docs/configuration/index.html')).toContain('worktreeDir')
    expect(pages.get('de/docs/examples/index.html')).toContain('<pre')
  })

  it('carries no owner decision note on any page', () => {
    for (const [path, html] of pages) {
      expect(html, path).not.toContain('data-owner-decision')
      expect(html, path).not.toContain('OWNER DECISION')
    }
  })

  it('gives the legal pages the same header, theme switch and footer as every page', () => {
    for (const path of PAGE_PATHS.filter((p) => /imprint|privacy/.test(p))) {
      const html = pages.get(path) ?? ''
      expect(html, path).toContain('<header')
      expect(html, path).toContain('<footer')
      expect(count(html, '<main'), path).toBe(1)
      expect(html, path).toContain('data-mode="')
    }
  })

  it('carries the operator placeholder on both legal pages in both languages and nowhere else', () => {
    const tag = `<meta name="operator" content="${OPERATOR_PLACEHOLDER}" />`
    for (const [path, html] of pages) {
      const legal = /^(de|en)\/(imprint|privacy)\//.test(path)
      expect(count(html, tag), path).toBe(legal ? 1 : 0)
      expect(count(html, OPERATOR_PLACEHOLDER), path).toBe(legal ? 1 : 0)
    }
  })

  it('holds tokens and no operator fact on a legal page, since the server fills them', () => {
    for (const path of PAGE_PATHS.filter((p) => /imprint|privacy/.test(p))) {
      const html = pages.get(path) ?? ''
      expect(html, path).not.toContain('role="status"')
      expect(html, path).toContain(fieldToken('name'))
      expect(html, path).toContain(fieldToken('street'))
      expect(html, path).toContain(`mailto:${fieldToken('email')}`)
      expect(html, path).not.toMatch(/mailto:(?!__GOVUE_OPERATOR_EMAIL__)/)
      for (const field of ['phone', 'dataProtection'] as const) {
        const { begin, end } = lineTokens(field)
        expect(count(html, begin), `${path} ${field}`).toBe(count(html, end))
      }
    }
  })

  it('opens and closes every optional line of the imprint', () => {
    for (const lang of ['de', 'en']) {
      const html = pages.get(`${lang}/imprint/index.html`) ?? ''
      for (const field of ['country', 'phone', 'representative', 'register', 'vatId'] as const) {
        const { begin, end } = lineTokens(field)
        expect(count(html, begin), `${lang} ${field}`).toBeGreaterThan(0)
        expect(count(html, end), `${lang} ${field}`).toBe(count(html, begin))
      }
    }
  })

  it('loads nothing from another origin', () => {
    for (const [path, html] of pages) {
      const fetched = html.match(
        /<(?:script|link|img|iframe)\b[^>]*\b(?:src|href)="https?:\/\/[^"]*"/g,
      )
      const external = (fetched ?? []).filter((tag) => !/rel="(?:canonical|alternate)"/.test(tag))
      expect(external, path).toEqual([])
    }
  })
})
