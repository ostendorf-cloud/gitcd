<!-- Copyright 2026 Simon Ostendorf -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { siteName } from '../../shared/settings'
import { operator } from '../legal/operator'

// The frame and the text are the shared ones. The operator comes from the running image: without
// it the page shows its title and one sentence.
const { t, locale } = useI18n()
const switchLocalePath = useSwitchLocalePath()
useLegalHead('/imprint', () => t('imprint.title'), () => t('imprint.description', { product: siteName }))
</script>

<template>
  <CustomLegalPage
    :title="t('imprint.title')"
    :locale="locale"
    :operator="operator"
    :missing-label="t('legal.missing')"
    :german-to="switchLocalePath('de-DE')"
  >
    <CustomLegalOperator kind="imprint" :locale="locale" :operator="operator" />
  </CustomLegalPage>
</template>
