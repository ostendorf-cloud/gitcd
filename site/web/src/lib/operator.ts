import { inject, type InjectionKey } from 'vue'

/**
 * The name of the meta tag that carries the operator. The prerender writes it into the imprint
 * and the privacy page of every language (entry-server.ts), with OPERATOR_PLACEHOLDER as its
 * content. The server replaces the placeholder with the operator of the deployment, as JSON,
 * once at start (site/cmd/frontend/site.go), through govue's operator package. The same package
 * fills the tokens of TOKEN_OPERATOR in the page text, so the operator is readable without
 * JavaScript.
 */
export const OPERATOR_META = 'operator'

/** The content the prerender writes into the tag. site/cmd/frontend/site.go names the same. */
export const OPERATOR_PLACEHOLDER = '__GITCD_OPERATOR__'

/**
 * Who the imprint and the privacy page name. The field names are the JSON tags of govue's
 * operator.Operator. The five required fields are set on every served page, because the server
 * refuses to start without them. The optional ones are left out when empty.
 */
export interface Operator {
  name: string
  street: string
  postalCode: string
  city: string
  email: string
  country?: string
  phone?: string
  representative?: string
  register?: string
  vatId?: string
  contentResponsible?: string
  dataProtection?: string
}

const REQUIRED_FIELDS = ['name', 'street', 'postalCode', 'city', 'email'] as const
const OPTIONAL_FIELDS = [
  'country',
  'phone',
  'representative',
  'register',
  'vatId',
  'contentResponsible',
  'dataProtection',
] as const

/**
 * parseOperator reads the content of the tag. It returns null when the content is missing, is
 * still the placeholder (the prerendered file as the Vite dev server or a test serves it), is
 * not JSON, or lacks a required field. A page then says the details are not available instead of
 * showing a blank name. An optional field that is empty or not a string is left out.
 */
export function parseOperator(content: string | null | undefined): Operator | null {
  if (!content) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(content)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null
  const record = parsed as Record<string, unknown>

  const operator: Partial<Operator> = {}
  for (const field of REQUIRED_FIELDS) {
    const value = record[field]
    if (typeof value !== 'string' || value.trim() === '') return null
    operator[field] = value.trim()
  }
  for (const field of OPTIONAL_FIELDS) {
    const value = record[field]
    if (typeof value === 'string' && value.trim() !== '') operator[field] = value.trim()
  }
  return operator as Operator
}

/** readOperator reads the operator out of the tag of a document. */
export function readOperator(doc: Document = document): Operator | null {
  return parseOperator(doc.querySelector(`meta[name="${OPERATOR_META}"]`)?.getAttribute('content'))
}

type OptionalField = (typeof OPTIONAL_FIELDS)[number]

/** The optional fields, the ones a page can wrap in a line the server removes when empty. */
export type OperatorLineField = OptionalField

/** The token of one field, as govue's operator.Fill reads it: the JSON name in upper snake case. */
const TOKEN_KEYS: Record<keyof Operator, string> = {
  name: 'NAME',
  street: 'STREET',
  postalCode: 'POSTAL_CODE',
  city: 'CITY',
  email: 'EMAIL',
  country: 'COUNTRY',
  phone: 'PHONE',
  representative: 'REPRESENTATIVE',
  register: 'REGISTER',
  vatId: 'VAT_ID',
  contentResponsible: 'CONTENT_RESPONSIBLE',
  dataProtection: 'DATA_PROTECTION',
}

const TOKEN_PREFIX = '__GOVUE_OPERATOR_'

/** fieldToken is the text the server replaces with the value of one field. */
export function fieldToken(field: keyof Operator): string {
  return `${TOKEN_PREFIX}${TOKEN_KEYS[field]}__`
}

/** lineTokens are the two tokens around a line the server removes when the field is empty. */
export function lineTokens(field: OperatorLineField): { begin: string; end: string } {
  return {
    begin: `${TOKEN_PREFIX}BEGIN_${TOKEN_KEYS[field]}__`,
    end: `${TOKEN_PREFIX}END_${TOKEN_KEYS[field]}__`,
  }
}

/**
 * TOKEN_OPERATOR is the operator the prerender renders: every field is its own token and every
 * optional line is present, wrapped in its line tokens. The server fills the tokens at start, so
 * the build holds no operator fact.
 */
export const TOKEN_OPERATOR: Readonly<Operator> = Object.freeze(
  Object.fromEntries(
    (Object.keys(TOKEN_KEYS) as (keyof Operator)[]).map((field) => [field, fieldToken(field)]),
  ) as unknown as Operator,
)

/** isTokenOperator is true for the operator of the prerender, and for no other. */
export function isTokenOperator(operator: Operator): boolean {
  return operator === TOKEN_OPERATOR
}

/** The key under which the prerender provides TOKEN_OPERATOR to the app. */
export const OPERATOR_KEY: InjectionKey<Operator> = Symbol('operator')

/**
 * useOperator is the operator of this deployment, or null when it is not known. The prerender
 * provides TOKEN_OPERATOR. In the browser the tag is read during the setup, before the first
 * render, because the server already wrote the same facts into the page text and the hydration
 * must find the text it renders: a read after the mount would first render the status line.
 * Without a tag, a placeholder or an invalid tag (a dev render) it is null.
 */
export function useOperator(): Operator | null {
  const provided = inject(OPERATOR_KEY, null)
  if (provided) return provided
  return typeof document === 'undefined' ? null : readOperator()
}

/**
 * phoneHref is the tel: link of a phone number as the operator writes it: the digits and a
 * leading plus, without spaces, dashes or brackets.
 */
export function phoneHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`
}
