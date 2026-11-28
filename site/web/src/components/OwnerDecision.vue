<script setup lang="ts">
// A visible note where a legal text needs a fact only the site's owner can
// supply. The owner replaces the note with the fact and reviews the text
// before the site goes live. legal.test.ts counts the notes of each page.
</script>

<template>
  <aside
    data-owner-decision
    class="rounded-md border border-border-strong bg-warning-subtle p-3 text-base text-warning-text"
  >
    <p class="font-semibold">OWNER DECISION</p>
    <slot />
  </aside>
</template>
