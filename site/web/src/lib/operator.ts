import { onMounted, readonly, ref, type Ref } from 'vue'

/**
 * The name of the meta tag that carries the operator. The prerender writes it into the imprint
 * and the privacy page of every language (entry-server.ts), with OPERATOR_PLACEHOLDER as its
 * content. The server replaces the placeholder with the operator of the deployment, as JSON,
 * once at start (site/cmd/frontend/site.go), through govue's operator package.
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

/**
 * useOperator is the operator of this deployment, or null while it is not known. The tag is read
 * once the page is mounted and never during the render, so the server render and the first client
 * render show the same and the hydration matches. On the server it stays null.
 */
export function useOperator(): Readonly<Ref<Operator | null>> {
  const operator = ref<Operator | null>(null)
  onMounted(() => {
    operator.value = readOperator()
  })
  return readonly(operator)
}

/**
 * phoneHref is the tel: link of a phone number as the operator writes it: the digits and a
 * leading plus, without spaces, dashes or brackets.
 */
export function phoneHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`
}
