<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
// The color mode control of the UI library. The page is prerendered, so the server does not know the
// stored choice. The control is drawn in the browser, and the server leaves a box of the same size
// in its place, so the page does not move and the control never shows a wrong choice.
const { t } = useI18n()
</script>

<template>
  <ClientOnly>
    <CustomThemeSwitch
      :label="t('preferences.theme')"
      :light-label="t('theme.light')"
      :dark-label="t('theme.dark')"
      :system-label="t('theme.system')"
    />
    <template #fallback>
      <span class="inline-block h-8 w-[6.75rem]" aria-hidden="true" />
    </template>
  </ClientOnly>
</template>
