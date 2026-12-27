<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
// A switch of commands: one tab per variant, the command of the chosen one below. Used for the ways
// to install and for the shells. The names of the tabs are texts of the page, the commands are not.
interface Variant {
  id: string
  label: string
  command: string
  note?: string
}
const props = defineProps<{ variants: Variant[]; label: string }>()
const model = ref(props.variants[0]?.id ?? '')
</script>

<template>
  <UiTabs v-model="model" class="w-full">
    <UiTabsList :aria-label="label" class="h-auto flex-wrap justify-start">
      <UiTabsTrigger v-for="variant in variants" :key="variant.id" :value="variant.id">
        {{ variant.label }}
      </UiTabsTrigger>
    </UiTabsList>
    <UiTabsContent v-for="variant in variants" :key="variant.id" :value="variant.id">
      <p v-if="variant.note" class="mb-1 text-xs text-muted-foreground">{{ variant.note }}</p>
      <pre
        class="terminal overflow-x-auto rounded-lg px-4 py-3 text-sm leading-relaxed"
        tabindex="0"
      ><code>{{ variant.command }}</code></pre>
    </UiTabsContent>
  </UiTabs>
</template>
