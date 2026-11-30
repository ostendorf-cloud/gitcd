<script setup lang="ts">
import { GovueSkipLink } from '@ostendorf-cloud/govue'

import SiteFooter from './SiteFooter.vue'
import SiteHeader from './SiteHeader.vue'

// The frame of every page: skip link, header and footer. The page puts a
// GovuePage, the one main landmark, in the slot. A legal page uses a
// GovueLegalPage there, with its own skip link and language switch turned off.
defineProps<{ path: string }>()
</script>

<template>
  <GovueSkipLink />
  <SiteHeader :path="path" />
  <slot />
  <SiteFooter />
</template>
