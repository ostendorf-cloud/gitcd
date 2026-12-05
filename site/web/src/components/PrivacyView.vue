<script setup lang="ts">
import { GovueLegalPage } from '@ostendorf-cloud/govue'

import { copy } from '../lib/copy'
import { useLocale } from '../lib/language'
import { useOperator } from '../lib/operator'
import PrivacyTextDe from '../legal/PrivacyTextDe.vue'
import PrivacyTextEn from '../legal/PrivacyTextEn.vue'
import SiteShell from './SiteShell.vue'

// The privacy statement of this site, written from what the server really
// does. Every claim about the server is pinned by a test in
// site/cmd/frontend/legal_test.go, and the clauses of the text by
// legal/legalTexts.test.ts. The owner reviews the text before the page goes
// live. The operator comes from the page head, where the server wrote it at start, and is read
// after the mount.
const locale = useLocale()
const operator = useOperator()
</script>

<template>
  <SiteShell path="/privacy">
    <GovueLegalPage
      page="privacy"
      :title="copy[locale].privacyTitle"
      :skip-link="false"
      :language-switch="false"
    >
      <PrivacyTextDe v-if="locale === 'de'" :operator="operator" />
      <PrivacyTextEn v-else :operator="operator" />
    </GovueLegalPage>
  </SiteShell>
</template>
