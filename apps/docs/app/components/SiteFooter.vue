<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import type { AppVersion } from '#ui/app-version'

const duxt = useDuxtConfig()
const localeLink = useDuxtLink()
const { t } = useI18n({
  messages: {
    'en-US': {
      development: 'Development build',
      releaseNotes: 'Release notes for version {version}',
      legalLinks: 'Legal',
      projectLinks: 'Project links',
    },
    'de-DE': {
      development: 'Entwicklungsversion',
      releaseNotes: 'Versionshinweise für Version {version}',
      legalLinks: 'Rechtliches',
      projectLinks: 'Projektlinks',
    },
  },
})
const value = process.env.APP_VERSION?.replace(/^v(?=\d)/, '')
const version = computed<AppVersion>(() => {
  if (!value || value === 'dev') {
    return { kind: 'build', value: 'dev', label: t('development') }
  }
  return {
    kind: 'release',
    value,
    label: t('releaseNotes', { version: value }),
    releaseNotesUrl: `https://github.com/ostendorf-cloud/gitcd/releases/tag/v${value}`,
  }
})
</script>

<template>
  <CustomSiteFooter
    class="mt-16"
    container-class="max-w-(--duxt-container-width)"
    :version="version"
    :copyright="duxt.footer?.copyright ?? ''"
    :legal-label="t('legalLinks')"
    :links-label="t('projectLinks')"
    :imprint-label="t('duxt.footer.legal.imprint')"
    :privacy-label="t('duxt.footer.legal.privacyPolicy')"
    :imprint-url="duxt.legal?.imprint ?? ''"
    :privacy-url="duxt.legal?.privacyPolicy ?? ''"
    repository-label=""
    docs-label=""
  >
    <NuxtLink :to="localeLink('/getting-started/what-is-gitcd')" :aria-label="duxt.title">
      <DuxtBrand size="sm" />
    </NuxtLink>
  </CustomSiteFooter>
</template>
