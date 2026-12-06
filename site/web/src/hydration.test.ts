import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createSSRApp } from 'vue'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

import { files } from './entry-server'
import { createSiteI18n } from './lib/language'
import { OPERATOR_META, fieldToken, lineTokens, type Operator } from './lib/operator'
import App from './App.vue'
import { viewFor } from './site'

// The server fills the tokens of the prerendered legal pages with govue's operator.Fill, and the
// browser then hydrates the filled page. Vue warns about every difference between the markup it
// finds and the one it renders, so a warning here is a hydration mismatch in a browser. The
// fill below follows the token grammar of Fill (operator/fill.go in govue) for the cases tested.
// site/cmd/frontend/operator_test.go runs the real Fill over the real build.

const template = readFileSync(join(process.cwd(), 'index.html'), 'utf-8')

const REQUIRED: Operator = {
  name: 'Example Operator & Co',
  street: 'Example Street 1',
  postalCode: '12345',
  city: 'Example City',
  email: 'contact@example.com',
}

const FULL: Operator = {
  ...REQUIRED,
  country: 'Germany',
  phone: '+49 30 0000000',
  representative: 'Example Person',
  register: 'Example court, HRB 0',
  vatId: 'DE000000000',
  contentResponsible: 'Example Editor',
  dataProtection: 'privacy@example.com',
}

const OPTIONAL = [
  'country',
  'phone',
  'representative',
  'register',
  'vatId',
  'contentResponsible',
  'dataProtection',
] as const

function escapeText(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&#34;')
    .replaceAll("'", '&#39;')
}

/** fill is operator.Fill: an empty optional line goes with its tokens, every field token is
 *  replaced by its escaped value. The editorial name falls back to the name, as site.go does. */
function fill(page: string, operator: Operator): string {
  const values: Operator = {
    ...operator,
    contentResponsible: operator.contentResponsible ?? operator.name,
  }
  let out = page
  for (const field of OPTIONAL) {
    const { begin, end } = lineTokens(field)
    const empty = !values[field]
    out = out.replaceAll(new RegExp(`${begin}([\\s\\S]*?)${end}`, 'g'), empty ? '' : '$1')
  }
  for (const [field, value] of Object.entries(values)) {
    out = out.replaceAll(fieldToken(field as keyof Operator), escapeText(value ?? ''))
  }
  return out
}

let pages: Map<string, string>

beforeAll(async () => {
  const written = await files(template)
  pages = new Map(written.map((file) => [file.path, file.content]))
})

afterEach(() => {
  document.head.querySelectorAll(`meta[name="${OPERATOR_META}"]`).forEach((tag) => tag.remove())
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

function appMarkup(path: string): string {
  const html = pages.get(path) ?? ''
  const start = html.indexOf('<div id="app">') + '<div id="app">'.length
  return html.slice(start, html.indexOf('</div>\n    <script', start))
}

const bare: Operator = { ...REQUIRED }
const operators: [string, Operator][] = [
  ['every optional field set', FULL],
  ['the five required fields only', bare],
  ['one optional field set', { ...REQUIRED, vatId: 'DE000000000' }],
  ['no phone and no country', { ...FULL, phone: undefined, country: undefined }],
]

describe.each([
  ['de', 'imprint'],
  ['en', 'imprint'],
  ['de', 'privacy'],
  ['en', 'privacy'],
] as const)('the %s %s page', (lang, page) => {
  it.each(operators)('hydrates without a mismatch with %s', async (_name, operator) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})

    const filled = fill(appMarkup(`${lang}/${page}/index.html`), operator)
    expect(filled).not.toContain('__GOVUE_OPERATOR_')

    const tag = document.createElement('meta')
    tag.setAttribute('name', OPERATOR_META)
    tag.setAttribute('content', JSON.stringify(operator))
    document.head.append(tag)

    const container = document.createElement('div')
    container.id = 'app'
    container.innerHTML = filled
    document.body.append(container)

    const app = createSSRApp(App, { view: viewFor(`/${page}`) })
    app.use(createSiteI18n(lang))
    app.mount(container)
    await nextTick()

    expect(warn.mock.calls).toEqual([])
    expect(error.mock.calls).toEqual([])
    // The page names the operator, and no status line replaces it.
    expect(container.textContent).toContain(operator.name)
    expect(container.querySelector('[role="status"]')).toBeNull()
    // Only the phone link target is added after the mount.
    const phone = container.querySelector('a[href^="tel:"]')
    expect(phone === null).toBe(!operator.phone)
    app.unmount()
  })
})
