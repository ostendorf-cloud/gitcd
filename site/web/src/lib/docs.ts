import type { LocaleCode } from '@ostendorf-cloud/govue'

import generated from '../generated/docs.json'

export interface DocHeading {
  id: string
  text: string
}

/** One rendered Markdown file. The HTML is built at build time from the
 *  repository's own files by cmd/docsgen, never from user input. */
export interface DocPage {
  slug: string
  title: string
  html: string
  headings: DocHeading[]
}

const docs: Record<string, Record<string, DocPage> | undefined> = generated

/** docPage is the rendered page of one slug in one language. A missing page
 *  is a broken build, so it throws instead of rendering an empty page. */
export function docPage(locale: LocaleCode, slug: string): DocPage {
  const page = docs[locale]?.[slug]
  if (page === undefined) {
    throw new Error(`gitcd site: no rendered page "${slug}" for language "${locale}"`)
  }
  return page
}
