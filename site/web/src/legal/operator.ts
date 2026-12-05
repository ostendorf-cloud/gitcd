import { LANGUAGE_STORAGE_KEY, THEME_STORAGE_KEY } from '@ostendorf-cloud/govue'

// The operator of the site is no part of this package. The deployment supplies it and the
// imprint and the privacy page read it from the page, see lib/operator.ts.

/** The names govue uses, so a rename in govue changes the privacy text with it. */
export const STORAGE = {
  /** The key under which the browser keeps the colour scheme, named in the privacy text. */
  themeKey: THEME_STORAGE_KEY,
  /**
   * The cookie the server reads, when a browser sends it, to pick the language of a redirect.
   * This site never sets it.
   */
  languageCookie: LANGUAGE_STORAGE_KEY,
} as const
