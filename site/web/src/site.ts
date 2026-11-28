import {
  legalRouteDefs,
  localeFromPath,
  type LocaleCode,
  type RouteDef,
} from '@ostendorf-cloud/govue'

/** The public origin, for the canonical and hreflang links and the sitemap. */
export const ORIGIN = 'https://gitcd.ostendorf.cloud'

/** The repository the links to the source point at. */
export const REPO_URL = 'https://github.com/ostendorf-cloud/gitcd'

/** The documentation pages below /docs, in navigation order. They are the
 *  slugs cmd/docsgen renders from docs/. */
export const DOC_SLUGS = ['install', 'examples', 'commands', 'configuration'] as const

export type DocSlug = (typeof DOC_SLUGS)[number]

/** The site shows no terms page: it sells nothing. */
export const LEGAL_SLUGS = ['imprint', 'privacy'] as const

export type LegalSlug = (typeof LEGAL_SLUGS)[number]

/** The routes without a language prefix. localizedFiles writes one page per
 *  route and language and the sitemap. */
export const routes: RouteDef[] = [
  { path: '/', public: true },
  ...DOC_SLUGS.map((slug) => ({ path: `/docs/${slug}`, public: true })),
  ...legalRouteDefs({}),
]

/** What a path shows. */
export type View =
  | { name: 'home' }
  | { name: 'doc'; slug: DocSlug }
  | { name: 'legal'; page: LegalSlug }
  | { name: 'notfound' }

/** sourcePath is the route path of a served path: the language prefix and a
 *  trailing slash are dropped. */
export function sourcePath(path: string): string {
  const locale = localeFromPath(path)
  let rest = locale === undefined ? path : path.slice(locale.length + 1)
  if (rest.length > 1 && rest.endsWith('/')) rest = rest.slice(0, -1)
  return rest === '' ? '/' : rest
}

/** localeOfPath is the language of a served path. A path without a prefix is
 *  German, the default of the site. */
export function localeOfPath(path: string): LocaleCode {
  return localeFromPath(path) ?? 'de'
}

/** viewFor maps a route path without a language prefix to its view. */
export function viewFor(path: string): View {
  if (path === '/') return { name: 'home' }
  const doc = DOC_SLUGS.find((slug) => path === `/docs/${slug}`)
  if (doc !== undefined) return { name: 'doc', slug: doc }
  const legal = LEGAL_SLUGS.find((slug) => path === `/${slug}`)
  if (legal !== undefined) return { name: 'legal', page: legal }
  return { name: 'notfound' }
}
