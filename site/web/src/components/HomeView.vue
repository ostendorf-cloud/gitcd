<script setup lang="ts">
import { computed } from 'vue'
import { GovuePage, localizedPath } from '@ostendorf-cloud/govue'

import { copy } from '../lib/copy'
import { docPage } from '../lib/docs'
import { useLocale } from '../lib/language'
import { REPO_URL } from '../site'
import SiteShell from './SiteShell.vue'

const locale = useLocale()
const text = computed(() => copy[locale.value])
// The README, rendered at build time. Its first heading is dropped: the page
// writes its own.
const page = computed(() => docPage(locale.value, 'home'))
</script>

<template>
  <SiteShell path="/">
    <GovuePage>
      <div class="flex flex-col gap-4">
        <h1 class="text-4xl font-semibold text-text">{{ text.brand }}</h1>
        <div class="flex flex-wrap gap-3">
          <a
            :href="localizedPath('/docs/install', locale)"
            class="inline-flex min-h-11 items-center justify-center rounded-md bg-accent-strong px-4 text-base font-medium text-accent-on transition-colors hover:bg-accent-strong-hover"
          >
            {{ text.install }}
          </a>
          <a
            :href="REPO_URL"
            class="inline-flex min-h-11 items-center justify-center rounded-md border border-border-strong bg-surface px-4 text-base font-medium text-text transition-colors hover:bg-surface-hover"
          >
            {{ text.source }}
          </a>
        </div>
        <p v-if="text.docsEnglish" class="text-sm text-text-muted">{{ text.docsEnglish }}</p>
      </div>
      <div class="docs" v-html="page.html" />
    </GovuePage>
  </SiteShell>
</template>
