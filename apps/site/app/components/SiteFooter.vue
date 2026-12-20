<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
const { t } = useI18n()
const links = useSiteLinks()
const year = useCopyrightYear()

const linkClass =
  'inline-flex items-center gap-1.5 rounded-sm underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none'

// The imprint and the privacy policy are hosted by the operator. They show when the settings of
// the running image name them, and they are absent otherwise.
const legal = computed(() =>
  [
    { href: links.value.imprint, label: t('footer.imprint') },
    { href: links.value.privacy, label: t('footer.privacy') },
  ].filter((item): item is { href: string; label: string } => item.href !== null),
)
// The nav stays while one of its links is set. The file server reads this attribute.
const legalSettings = computed(() => legal.value.map((item) => item.href).join(' '))
</script>

<template>
  <footer class="border-t px-4 py-8 sm:px-6">
    <div class="mx-auto flex max-w-6xl flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <p class="text-sm text-muted-foreground">{{ t('footer.copyright', { year }) }}</p>
      <div class="flex flex-col gap-3 sm:items-end">
        <nav v-if="links.repository" :data-ss-any="links.repository" :aria-label="t('footer.label')">
          <ul class="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <li :data-ss-any="links.repository">
              <a :class="linkClass" :href="links.repository"><GithubMark />{{ t('footer.repository') }}</a>
            </li>
          </ul>
        </nav>
        <nav v-if="legal.length > 0" :data-ss-any="legalSettings" :aria-label="t('footer.legalLabel')">
          <ul class="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
            <li v-for="item in legal" :key="item.href" :data-ss-any="item.href">
              <a :class="linkClass" :href="item.href" target="_blank" rel="noopener noreferrer"
                >{{ item.label }}<span class="sr-only"> {{ t('footer.newTab') }}</span></a
              >
            </li>
          </ul>
        </nav>
      </div>
    </div>
  </footer>
</template>
