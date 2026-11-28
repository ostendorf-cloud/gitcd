import {
  createGovueI18n,
  useLanguage,
  type GovueI18n,
  type LocaleCode,
} from '@ostendorf-cloud/govue'
import { computed, type ComputedRef } from 'vue'

/** createSiteI18n is govue's language layer for one page. The language comes
 *  from the path alone and nothing is stored: the visitor's choice is the
 *  address, so no cookie and no local storage entry is written for it. The
 *  German texts address the visitor formally, as the legal pages do. */
export function createSiteI18n(locale: LocaleCode): GovueI18n {
  return createGovueI18n({ locale, storage: { kind: 'none' }, formality: 'formal' })
}

/** useLocale is the active language as one of the site's two codes. govue
 *  types it as a string, and the site only ever installs de or en. */
export function useLocale(): ComputedRef<LocaleCode> {
  const { locale } = useLanguage()
  return computed(() => (locale.value === 'en' ? 'en' : 'de'))
}
