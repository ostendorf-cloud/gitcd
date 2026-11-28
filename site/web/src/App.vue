<script setup lang="ts">
import DocsView from './components/DocsView.vue'
import HomeView from './components/HomeView.vue'
import ImprintView from './components/ImprintView.vue'
import NotFoundView from './components/NotFoundView.vue'
import PrivacyView from './components/PrivacyView.vue'
import type { View } from './site'

// The site has no client router: every page is its own prerendered document
// and a link is a full page load. The view comes from the served path.
defineProps<{ view: View }>()
</script>

<template>
  <HomeView v-if="view.name === 'home'" />
  <DocsView v-else-if="view.name === 'doc'" :slug="view.slug" />
  <ImprintView v-else-if="view.name === 'legal' && view.page === 'imprint'" />
  <PrivacyView v-else-if="view.name === 'legal' && view.page === 'privacy'" />
  <NotFoundView v-else />
</template>
