import { localizeRoutes, type LocaleCode, type LocalizedRoute } from '@ostendorf-cloud/govue'
import {
  HEAD_PLACEHOLDER,
  injectIntoTemplate,
  localizedFiles,
  render,
} from '@ostendorf-cloud/govue/server'
import type { PrerenderFile } from '@ostendorf-cloud/govue/server'

import App from './App.vue'
import NotFoundView from './components/NotFoundView.vue'
import { copy } from './lib/copy'
import { createSiteI18n } from './lib/language'
import { OPERATOR_KEY, OPERATOR_META, OPERATOR_PLACEHOLDER, TOKEN_OPERATOR } from './lib/operator'
import { ORIGIN, routes, viewFor, type View } from './site'

const META_PLACEHOLDER = '<!--app-meta-->'
const LOCALES: readonly LocaleCode[] = ['de', 'en']

/** The page title and description of one view in one language. */
export function metaFor(view: View, locale: LocaleCode): { title: string; description: string } {
  const text = copy[locale]
  switch (view.name) {
    case 'home':
      return { title: text.homeTitle, description: text.homeDescription }
    case 'doc':
      return {
        title: `${text.nav[view.slug]} · ${text.brand}`,
        description: text.docDescription[view.slug],
      }
    case 'legal':
      return {
        title: `${view.page === 'imprint' ? text.imprintTitle : text.privacyTitle} · ${text.brand}`,
        description: text.legalDescription,
      }
    case 'notfound':
      return { title: `${text.notFoundTitle} · ${text.brand}`, description: text.notFoundText }
  }
}

function escapeAttribute(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/**
 * metaMarkup is the title and the description of a page as head markup. The imprint and the
 * privacy page also carry the operator tag. Its content is the placeholder, which the server
 * replaces at start with the operator of the deployment, so the build holds no operator fact.
 * The text of those pages carries tokens the server fills the same way, see TOKEN_OPERATOR.
 * No other page carries the tag.
 */
export function metaMarkup(view: View, locale: LocaleCode): string {
  const { title, description } = metaFor(view, locale)
  const t = escapeAttribute(title)
  const d = escapeAttribute(description)
  const tags = [
    `<title>${t}</title>`,
    `<meta name="description" content="${d}" />`,
    `<meta property="og:title" content="${t}" />`,
    `<meta property="og:description" content="${d}" />`,
    '<meta property="og:type" content="website" />',
  ]
  if (view.name === 'legal') {
    tags.push(`<meta name="${OPERATOR_META}" content="${OPERATOR_PLACEHOLDER}" />`)
  }
  return tags.join('\n    ')
}

/** The file localizedFiles writes for a variant: /de/ is de/index.html and
 *  /de/imprint is de/imprint/index.html. */
function filePath(variant: LocalizedRoute): string {
  const relative = variant.path.slice(1)
  return relative.endsWith('/') ? `${relative}index.html` : `${relative}/index.html`
}

function setLanguage(template: string, locale: LocaleCode): string {
  const tag = '<html lang="de"'
  if (!template.includes(tag)) {
    throw new Error(`gitcd site: the template has no ${tag} start tag`)
  }
  return template.replace(tag, `<html lang="${locale}"`)
}

/** files is what govue-prerender --out-dir writes: one page per route and
 *  language, the sitemap and one 404 page per language. */
export async function files(template: string): Promise<PrerenderFile[]> {
  const written = await localizedFiles(routes, {
    origin: ORIGIN,
    template,
    render: (variant) =>
      render(App, {
        props: { view: viewFor(variant.source) },
        setup: (app) => {
          app.use(createSiteI18n(variant.locale))
          app.provide(OPERATOR_KEY, TOKEN_OPERATOR)
        },
      }),
  })

  const metaByPath = new Map<string, string>()
  for (const variant of localizeRoutes(routes)) {
    metaByPath.set(filePath(variant), metaMarkup(viewFor(variant.source), variant.locale))
  }

  const out: PrerenderFile[] = written.map((file) => {
    const meta = metaByPath.get(file.path)
    if (meta === undefined) return file
    return { path: file.path, content: injectIntoTemplate(file.content, meta, META_PLACEHOLDER) }
  })

  // The server answers an unknown path with the 404 page of its language, so
  // the pages are files of the build and not routes of the sitemap.
  for (const locale of LOCALES) {
    const html = await render(NotFoundView, {
      setup: (app) => {
        app.use(createSiteI18n(locale))
      },
    })
    let page = injectIntoTemplate(setLanguage(template, locale), '', HEAD_PLACEHOLDER)
    page = injectIntoTemplate(page, metaMarkup({ name: 'notfound' }, locale), META_PLACEHOLDER)
    out.push({ path: `${locale}/404.html`, content: injectIntoTemplate(page, html) })
  }
  return out
}
