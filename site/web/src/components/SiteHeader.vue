<script setup lang="ts">
import { computed } from 'vue'
import {
  GovueHeader,
  GovueLanguageSwitch,
  GovueNav,
  GovueThemeSwitch,
  localizedPath,
  type LocaleCode,
  type NavItem,
} from '@ostendorf-cloud/govue'

import { copy } from '../lib/copy'
import { useLocale } from '../lib/language'
import { DOC_SLUGS } from '../site'

// The route path of the page without a language prefix, such as /docs/install.
const props = defineProps<{ path: string }>()

const locale = useLocale()
const text = computed(() => copy[locale.value])

const items = computed<NavItem[]>(() => [
  {
    href: localizedPath('/', locale.value),
    label: text.value.home,
    current: props.path === '/',
  },
  ...DOC_SLUGS.map((slug) => ({
    href: localizedPath(`/docs/${slug}`, locale.value),
    label: text.value.nav[slug],
    current: props.path === `/docs/${slug}`,
  })),
])

// Each language is a real link to this page in that language, so the switch
// works without script and a crawler follows it.
function linkFor(code: string): string {
  return localizedPath(props.path, code as LocaleCode)
}
</script>

<template>
  <GovueHeader nav-placement="end">
    <template #brand>
      <a :href="localizedPath('/', locale)" class="inline-flex min-h-11 items-center">
        {{ text.brand }}
      </a>
    </template>
    <GovueNav :items="items" :aria-label="text.navLabel" />
    <!-- Below 1024px the cycle button and the other language only, so the row
         stays one row on a phone. display: none takes the part of the other
         width out of the accessibility tree, so a screen reader meets one. -->
    <template #theme>
      <span class="contents lg:hidden"><GovueThemeSwitch cycle /></span>
      <span class="hidden lg:contents"><GovueThemeSwitch compact /></span>
    </template>
    <template #actions>
      <span class="contents lg:hidden">
        <GovueLanguageSwitch :link-for="linkFor" others-only />
      </span>
      <span class="hidden lg:contents"><GovueLanguageSwitch :link-for="linkFor" /></span>
    </template>
  </GovueHeader>
</template>
