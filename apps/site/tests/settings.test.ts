// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest'
import { normalizeUrl, pageUrl, readSettings, variables } from '../shared/settings'

describe('readSettings', () => {
  it('has the public repository and the docs folder as defaults and no legal link', () => {
    expect(readSettings({})).toEqual({
      siteUrl: 'https://example.com',
      repositoryUrl: 'https://github.com/ostendorf-cloud/gitcd',
      docsUrl: 'https://github.com/ostendorf-cloud/gitcd/tree/main/docs',
      imprintUrl: '',
      privacyUrl: '',
      basePath: '',
    })
  })

  it('takes every address from its variable and drops a trailing slash', () => {
    const settings = readSettings({
      [variables.siteUrl]: 'https://example.com/',
      [variables.docsUrl]: 'https://docs.example.com/',
      [variables.imprintUrl]: 'https://legal.example.com/imprint',
      [variables.privacyUrl]: 'https://legal.example.com/privacy/',
      [variables.repositoryUrl]: 'https://git.example.com/org/site///',
    })
    expect(settings).toMatchObject({
      siteUrl: 'https://example.com',
      docsUrl: 'https://docs.example.com',
      imprintUrl: 'https://legal.example.com/imprint',
      privacyUrl: 'https://legal.example.com/privacy',
      repositoryUrl: 'https://git.example.com/org/site',
    })
  })

  it('treats an empty variable as unset, so an empty legal address gives no link', () => {
    const settings = readSettings({ [variables.imprintUrl]: '  ', [variables.privacyUrl]: '' })
    expect(settings.imprintUrl).toBe('')
    expect(settings.privacyUrl).toBe('')
    expect(readSettings({ [variables.siteUrl]: '  ' }).siteUrl).toBe('https://example.com')
  })

  it('refuses a value that is no http address and names the variable', () => {
    expect(() => readSettings({ [variables.imprintUrl]: 'imprint.example.com' })).toThrow(/IMPRINT_URL/)
    expect(() => readSettings({ [variables.docsUrl]: 'ftp://example.com' })).toThrow(/http/)
  })

  it('holds no legal address in its defaults: the repository names none', () => {
    const settings = readSettings({})
    expect([settings.imprintUrl, settings.privacyUrl]).toEqual(['', ''])
    expect(JSON.stringify(settings)).not.toContain('simon-ostendorf.de')
  })
})

describe('normalizeUrl', () => {
  it('refuses a query and a fragment', () => {
    expect(() => normalizeUrl('X', 'https://example.com/?a=1')).toThrow(/query/)
    expect(() => normalizeUrl('X', 'https://example.com/#a')).toThrow(/fragment/)
  })
})

describe('pageUrl', () => {
  it('puts the locale into the address of the page', () => {
    expect(pageUrl(readSettings({}), 'de-DE')).toBe('https://example.com/de-DE')
  })
})
