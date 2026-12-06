<script setup lang="ts">
import { GovueLegalPage } from '@ostendorf-cloud/govue'

import { copy } from '../lib/copy'
import { useLocale } from '../lib/language'
import { useOperator } from '../lib/operator'
import ImprintTextDe from '../legal/ImprintTextDe.vue'
import ImprintTextEn from '../legal/ImprintTextEn.vue'
import SiteShell from './SiteShell.vue'

// The imprint of this site. The text is the site's own, it names no dispute
// resolution body, and the owner reviews it before the page goes live. The operator is written
// into the text by the server at start. The browser reads it from the page head, where the server
// also wrote it, and renders the same text.
const locale = useLocale()
const operator = useOperator()
</script>

<template>
  <SiteShell path="/imprint">
    <GovueLegalPage
      page="imprint"
      :title="copy[locale].imprintTitle"
      :skip-link="false"
      :language-switch="false"
    >
      <ImprintTextDe v-if="locale === 'de'" :operator="operator" />
      <ImprintTextEn v-else :operator="operator" />
    </GovueLegalPage>
  </SiteShell>
</template>
