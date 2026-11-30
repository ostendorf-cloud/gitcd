<script setup lang="ts">
import { GovueLegalPage } from '@ostendorf-cloud/govue'

import { copy } from '../lib/copy'
import { useLocale } from '../lib/language'
import ImprintTextDe from '../legal/ImprintTextDe.vue'
import ImprintTextEn from '../legal/ImprintTextEn.vue'
import SiteShell from './SiteShell.vue'

// The imprint of this site. The text is the site's own, it names no dispute
// resolution body, and the owner reviews it before the page goes live.
const locale = useLocale()
</script>

<template>
  <SiteShell path="/imprint">
    <GovueLegalPage
      page="imprint"
      :title="copy[locale].imprintTitle"
      :skip-link="false"
      :language-switch="false"
    >
      <ImprintTextDe v-if="locale === 'de'" />
      <ImprintTextEn v-else />
    </GovueLegalPage>
  </SiteShell>
</template>
