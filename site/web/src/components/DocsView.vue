<script setup lang="ts">
import { computed } from 'vue'
import { GovuePage } from '@ostendorf-cloud/govue'

import { copy } from '../lib/copy'
import { docPage } from '../lib/docs'
import { useLocale } from '../lib/language'
import type { DocSlug } from '../site'
import SiteShell from './SiteShell.vue'

const props = defineProps<{ slug: DocSlug }>()

const locale = useLocale()
const text = computed(() => copy[locale.value])
const page = computed(() => docPage(locale.value, props.slug))
</script>

<template>
  <SiteShell :path="`/docs/${slug}`">
    <GovuePage width="shell">
      <div class="grid gap-8 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <nav
          v-if="page.headings.length > 0"
          :aria-label="text.onThisPage"
          class="lg:sticky lg:top-24 lg:self-start"
        >
          <p class="text-sm font-semibold text-text">{{ text.onThisPage }}</p>
          <ul class="mt-2 flex flex-col">
            <li v-for="heading in page.headings" :key="heading.id">
              <a
                :href="`#${heading.id}`"
                class="inline-flex min-h-11 items-center text-sm text-accent-text hover:underline"
              >
                {{ heading.text }}
              </a>
            </li>
          </ul>
        </nav>
        <div class="max-w-reading">
          <p v-if="text.docsEnglish" class="mb-4 text-sm text-text-muted">
            {{ text.docsEnglish }}
          </p>
          <div class="docs" v-html="page.html" />
        </div>
      </div>
    </GovuePage>
  </SiteShell>
</template>
