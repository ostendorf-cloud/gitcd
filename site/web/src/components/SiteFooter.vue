<script setup lang="ts">
import { computed } from 'vue'
import { GovueFooter, type FooterLink } from '@ostendorf-cloud/govue'

import { copy } from '../lib/copy'
import { useLocale } from '../lib/language'
import { REPO_URL } from '../site'

const locale = useLocale()
const text = computed(() => copy[locale.value])
const links = computed<FooterLink[]>(() => [{ href: REPO_URL, label: text.value.source }])
</script>

<template>
  <!-- The imprint and the privacy page in the active language. govue-check-legal
       fails a prerendered page without them. -->
  <GovueFooter :legal="['imprint', 'privacy']" :links="links" :note="text.note" />
</template>
