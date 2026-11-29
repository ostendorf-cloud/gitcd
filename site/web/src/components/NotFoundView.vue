<script setup lang="ts">
import { computed } from 'vue'
import { GovuePage, localizedPath } from '@ostendorf-cloud/govue'

import { copy } from '../lib/copy'
import { useLocale } from '../lib/language'
import SiteShell from './SiteShell.vue'

const locale = useLocale()
const text = computed(() => copy[locale.value])
</script>

<template>
  <SiteShell path="/">
    <GovuePage :title="text.notFoundTitle" :lead="text.notFoundText">
      <p>
        <a
          :href="localizedPath('/', locale)"
          class="inline-flex min-h-11 items-center text-accent-text hover:underline"
        >
          {{ text.notFoundBack }}
        </a>
      </p>
    </GovuePage>
  </SiteShell>
</template>
