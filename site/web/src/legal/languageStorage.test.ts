import { languageKey, type LanguageState } from '@ostendorf-cloud/govue'
import { createApp, h } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'

import { createSiteI18n } from '../lib/language'

// The privacy statement says this site sets no cookie and keeps nothing for the language. The
// language layer must not write one when the language changes.

beforeEach(() => {
  for (const cookie of document.cookie.split(';')) {
    const name = cookie.split('=')[0]?.trim()
    if (name) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`
  }
  localStorage.clear()
})

describe('the language layer of the site', () => {
  it('writes no cookie and no local storage entry when the language changes', () => {
    const app = createApp({ render: () => h('div') })
    app.use(createSiteI18n('de'))
    const state = app._context.provides[languageKey as symbol] as LanguageState
    state.setLocale('en')
    expect(state.locale.value).toBe('en')
    state.setLocale('de')
    expect(document.cookie).toBe('')
    expect(localStorage.length).toBe(0)
  })
})
