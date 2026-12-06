import { render, screen } from '@testing-library/vue'
import { afterEach, describe, expect, it } from 'vitest'

import ImprintView from '../components/ImprintView.vue'
import PrivacyView from '../components/PrivacyView.vue'
import { createSiteI18n } from './language'
import {
  OPERATOR_META,
  OPERATOR_PLACEHOLDER,
  parseOperator,
  phoneHref,
  readOperator,
} from './operator'

// Invented values on a reserved example domain. The repository holds no real operator fact.
const REQUIRED = {
  name: 'Example Operator',
  street: 'Example Street 1',
  postalCode: '12345',
  city: 'Example City',
  email: 'contact@example.com',
}

describe('parseOperator', () => {
  it('reads the five required fields', () => {
    expect(parseOperator(JSON.stringify(REQUIRED))).toEqual(REQUIRED)
  })

  it('reads the optional fields and trims every value', () => {
    const operator = parseOperator(
      JSON.stringify({
        ...REQUIRED,
        name: '  Example Operator ',
        country: 'Germany',
        phone: '+49 30 0000000',
        representative: 'Example Person',
        register: 'Example court, HRB 0',
        vatId: 'DE000000000',
        contentResponsible: 'Example Editor',
        dataProtection: 'privacy@example.com',
      }),
    )
    expect(operator).toEqual({
      ...REQUIRED,
      country: 'Germany',
      phone: '+49 30 0000000',
      representative: 'Example Person',
      register: 'Example court, HRB 0',
      vatId: 'DE000000000',
      contentResponsible: 'Example Editor',
      dataProtection: 'privacy@example.com',
    })
  })

  it('leaves out an optional field that is empty or not a string', () => {
    const operator = parseOperator(JSON.stringify({ ...REQUIRED, phone: ' ', vatId: 7 }))
    expect(operator).toEqual(REQUIRED)
  })

  it.each([
    ['nothing', undefined],
    ['null', null],
    ['an empty string', ''],
    ['the unsubstituted placeholder', OPERATOR_PLACEHOLDER],
    ['text that is not JSON', '{"name":'],
    ['an array', '[]'],
    ['a string', '"Example Operator"'],
    ['a null', 'null'],
  ])('returns null for %s', (_name, content) => {
    expect(parseOperator(content)).toBeNull()
  })

  it.each(Object.keys(REQUIRED))('returns null when %s is missing', (field) => {
    const record: Record<string, string> = { ...REQUIRED }
    delete record[field]
    expect(parseOperator(JSON.stringify(record))).toBeNull()
  })

  it.each(Object.keys(REQUIRED))('returns null when %s is blank or not a string', (field) => {
    expect(parseOperator(JSON.stringify({ ...REQUIRED, [field]: '  ' }))).toBeNull()
    expect(parseOperator(JSON.stringify({ ...REQUIRED, [field]: 1 }))).toBeNull()
  })
})

describe('phoneHref', () => {
  it.each([
    ['+49 30 0000000', 'tel:+49300000000'],
    ['+49 (0) 30-000 00 00', 'tel:+490300000000'],
    ['030 0000000', 'tel:0300000000'],
  ])('turns %s into %s', (phone, want) => {
    expect(phoneHref(phone)).toBe(want)
  })
})

function setOperatorTag(content: string): void {
  const tag = document.createElement('meta')
  tag.setAttribute('name', OPERATOR_META)
  tag.setAttribute('content', content)
  document.head.append(tag)
}

afterEach(() => {
  document.head.querySelectorAll(`meta[name="${OPERATOR_META}"]`).forEach((tag) => tag.remove())
})

describe('readOperator', () => {
  it('reads the tag of the document', () => {
    setOperatorTag(JSON.stringify(REQUIRED))
    expect(readOperator()).toEqual(REQUIRED)
  })

  it('returns null without a tag', () => {
    expect(readOperator()).toBeNull()
  })

  it('returns null while the tag holds the placeholder', () => {
    setOperatorTag(OPERATOR_PLACEHOLDER)
    expect(readOperator()).toBeNull()
  })
})

describe.each([
  ['the imprint', ImprintView],
  ['the privacy page', PrivacyView],
])('%s', (_name, view) => {
  it('shows the operator the head carries once it is mounted', async () => {
    setOperatorTag(JSON.stringify({ ...REQUIRED, phone: '+49 30 0000000' }))
    render(view, { global: { plugins: [createSiteI18n('en')] } })
    const mail = await screen.findByRole('link', { name: REQUIRED.email })
    expect(mail.getAttribute('href')).toBe(`mailto:${REQUIRED.email}`)
    expect(screen.getByRole('link', { name: '+49 30 0000000' }).getAttribute('href')).toBe(
      'tel:+49300000000',
    )
    expect(screen.getAllByText(/Example Operator/).length).toBeGreaterThan(0)
  })

  it('names nobody while the head carries no operator', async () => {
    setOperatorTag(OPERATOR_PLACEHOLDER)
    const { container } = render(view, { global: { plugins: [createSiteI18n('en')] } })
    await Promise.resolve()
    expect(container.textContent).toContain('This needs JavaScript.')
    expect(screen.queryByRole('link', { name: REQUIRED.email })).toBeNull()
  })
})
