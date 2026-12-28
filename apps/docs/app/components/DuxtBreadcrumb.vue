<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
const props = defineProps<{ path: string }>()
const localeLink = useDuxtLink()
const { section } = useDuxtSection(useDuxtNavigation().data)
const trail = await useDuxtBreadcrumb(() => props.path)

// Duxt drops the section when its link resolves to the current page. Keep
// its name on that first page without adding a link back to itself.
const firstPage = computed(() =>
  section.value?.to && localeLink(section.value.to) === localeLink(props.path),
)
</script>

<template>
  <UiBreadcrumb :aria-label="$t('duxt.nav.breadcrumb')">
    <UiBreadcrumbList>
      <template v-if="firstPage">
        <UiBreadcrumbItem>{{ section?.label }}</UiBreadcrumbItem>
        <UiBreadcrumbSeparator />
      </template>
      <template v-for="(item, index) in trail" :key="item.path">
        <UiBreadcrumbItem>
          <UiBreadcrumbPage v-if="index === trail.length - 1">{{ item.title }}</UiBreadcrumbPage>
          <UiBreadcrumbLink v-else as-child>
            <NuxtLink :to="localeLink(item.path)">{{ item.title }}</NuxtLink>
          </UiBreadcrumbLink>
        </UiBreadcrumbItem>
        <UiBreadcrumbSeparator v-if="index < trail.length - 1" />
      </template>
    </UiBreadcrumbList>
  </UiBreadcrumb>
</template>
