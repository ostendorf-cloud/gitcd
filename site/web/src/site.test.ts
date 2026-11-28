import { describe, expect, it } from 'vitest'

import { DOC_SLUGS, localeOfPath, routes, sourcePath, viewFor } from './site'

describe('sourcePath', () => {
  it.each([
    ['/de/', '/'],
    ['/en', '/'],
    ['/de/docs/install', '/docs/install'],
    ['/en/docs/install/', '/docs/install'],
    ['/de/imprint', '/imprint'],
    ['/unknown', '/unknown'],
  ])('maps %s to %s', (path, want) => {
    expect(sourcePath(path)).toBe(want)
  })
})

describe('localeOfPath', () => {
  it.each([
    ['/en/docs/install', 'en'],
    ['/de/privacy', 'de'],
    ['/', 'de'],
    ['/nowhere', 'de'],
  ])('maps %s to %s, German being the default', (path, want) => {
    expect(localeOfPath(path)).toBe(want)
  })
})

describe('viewFor', () => {
  it('shows the home page at the root', () => {
    expect(viewFor('/')).toEqual({ name: 'home' })
  })

  it.each(DOC_SLUGS)('shows the %s documentation page', (slug) => {
    expect(viewFor(`/docs/${slug}`)).toEqual({ name: 'doc', slug })
  })

  it.each(['imprint', 'privacy'] as const)('shows the %s legal page', (page) => {
    expect(viewFor(`/${page}`)).toEqual({ name: 'legal', page })
  })

  it.each(['/terms', '/agb', '/docs/other', '/docs'])('shows no page at %s', (path) => {
    expect(viewFor(path)).toEqual({ name: 'notfound' })
  })
})

describe('routes', () => {
  it('lists no terms page, the site sells nothing', () => {
    const paths = routes.map((route) => route.path)
    expect(paths).not.toContain('/terms')
    expect(paths).toContain('/imprint')
    expect(paths).toContain('/privacy')
  })

  it('has a view for every route', () => {
    for (const route of routes) {
      expect(viewFor(route.path).name).not.toBe('notfound')
    }
  })
})
