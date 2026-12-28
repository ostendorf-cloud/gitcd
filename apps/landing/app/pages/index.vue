<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { siteName } from '../../shared/settings'
import { ArrowRight, FolderTree, ListChecks, Monitor, Navigation, Scale, ShieldCheck, UserRound } from '@lucide/vue'
import { cdCommand, cloneCommand, installWays, shells } from '../../shared/content'
import { buildHead } from '../../shared/seo'
import { ogHeight, ogPath, ogWidth } from '../../shared/og'

// The page is thin: it sets the head and shows the sections in the order of the landing page rules:
// hero, features, how it works, comparison, self hosting and license, closing call to action.
const { t, locale } = useI18n()
const settings = useSiteSettings()
const links = useSiteLinks()
const docsPrefix = computed(() => locale.value === 'de-DE' ? '/de-DE' : '')
const base = useRuntimeConfig().app.baseURL

useHead(() =>
  buildHead({
    settings,
    locale: locale.value,
    title: t('meta.title', { product: siteName }),
    description: t('meta.description', { product: siteName }),
    image: {
      // The site address holds the base path already.
      url: `${settings.siteUrl}${ogPath(locale.value)}`,
      width: ogWidth,
      height: ogHeight,
      alt: t('meta.imageAlt', { product: siteName }),
    },
  }),
)

const installVariants = computed(() =>
  installWays.map((way) => ({ ...way, label: t(`install.${way.id}`), note: t(`install.${way.id}Note`) })),
)
const shellVariants = computed(() =>
  shells.map((shell) => ({ ...shell, label: shell.id, note: t('steps.shellNote', { file: shell.file }) })),
)

const features = [
  { key: 'layout', icon: FolderTree },
  { key: 'jump', icon: Navigation },
  { key: 'profiles', icon: UserRound },
  { key: 'overview', icon: ListChecks },
  { key: 'systems', icon: Monitor },
] as const
const steps = ['install', 'shell', 'clone', 'jump'] as const
</script>

<template>
  <div>
    <section class="relative isolate overflow-hidden border-b" aria-labelledby="hero-title">
      <div class="hero-backdrop" aria-hidden="true" />
      <div class="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-2 lg:items-center">
        <div class="min-w-0">
          <h1 id="hero-title" class="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            {{ t('hero.title') }}
          </h1>
          <p class="mt-5 max-w-xl text-lg text-muted-foreground">{{ t('hero.lead', { product: siteName }) }}</p>
          <div class="mt-8 max-w-xl">
            <CommandSwitch :variants="installVariants" :label="t('install.label')" />
            <p v-for="href in links.docs" :key="href" :data-ss-any="href" class="mt-2 text-sm text-muted-foreground">
              <i18n-t keypath="install.archives" tag="span">
                <template #link>
                  <a
                    :href="`${href}${docsPrefix}/getting-started/install`"
                    class="font-medium text-primary underline underline-offset-4"
                    >{{ t('install.archivesLink') }}</a
                  >
                </template>
              </i18n-t>
            </p>
          </div>
          <div class="mt-8 flex flex-wrap gap-3">
            <UiButton v-for="href in links.docs" :key="href" as-child size="lg">
              <a :href="href">{{ t('hero.docs') }}<ArrowRight aria-hidden="true" /></a>
            </UiButton>
            <UiButton v-for="href in links.repository" :key="href" as-child size="lg" variant="outline">
              <a :href="href"><GithubMark />{{ t('hero.repository') }}</a>
            </UiButton>
          </div>
        </div>
        <div class="min-w-0">
          <!-- The size is fixed, so the page does not move when the picture arrives. -->
          <img
            :src="`${base}img/screenshot.png`"
            :alt="t('hero.screenshotAlt', { product: siteName })"
            width="1280"
            height="720"
            class="h-auto w-full rounded-xl border shadow-xl"
            fetchpriority="high"
          />
        </div>
      </div>
    </section>

    <section class="border-b" aria-labelledby="features-title">
      <div class="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <h2 id="features-title" class="text-3xl font-semibold tracking-tight">{{ t('features.title', { product: siteName }) }}</h2>
        <ul class="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <li v-for="feature in features" :key="feature.key">
            <UiCard class="h-full">
              <UiCardHeader>
                <component :is="feature.icon" class="mb-2 size-6 text-primary" aria-hidden="true" />
                <UiCardTitle class="text-lg">{{ t(`features.${feature.key}.title`) }}</UiCardTitle>
                <UiCardDescription class="text-base">{{ t(`features.${feature.key}.text`, { product: siteName }) }}</UiCardDescription>
              </UiCardHeader>
            </UiCard>
          </li>
        </ul>
      </div>
    </section>

    <section class="border-b" aria-labelledby="steps-title">
      <div class="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <h2 id="steps-title" class="text-3xl font-semibold tracking-tight">{{ t('steps.title') }}</h2>
        <ol class="mt-10 grid gap-8 lg:grid-cols-2">
          <li v-for="(step, index) in steps" :key="step" class="flex min-w-0 gap-4">
            <span
              class="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
              aria-hidden="true"
              >{{ index + 1 }}</span
            >
            <div class="min-w-0 flex-1">
              <h3 class="text-lg font-semibold">{{ t(`steps.${step}.title`, { product: siteName }) }}</h3>
              <p class="mt-1 text-muted-foreground">{{ t(`steps.${step}.text`, { product: siteName }) }}</p>
              <div v-if="step === 'shell'" class="mt-3">
                <CommandSwitch :variants="shellVariants" :label="t('steps.shellLabel')" />
              </div>
              <pre
                v-else-if="step === 'clone'"
                class="terminal mt-3 overflow-x-auto rounded-lg px-4 py-3 text-sm"
                tabindex="0"
              ><code>{{ cloneCommand }}</code></pre>
              <pre
                v-else-if="step === 'jump'"
                class="terminal mt-3 overflow-x-auto rounded-lg px-4 py-3 text-sm"
                tabindex="0"
              ><code>{{ cdCommand }}</code></pre>
            </div>
          </li>
        </ol>
      </div>
    </section>

    <section
      v-for="href in links.docs"
      :key="href"
      :data-ss-any="href"
      class="border-b"
      aria-labelledby="comparison-title"
    >
      <div class="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <h2 id="comparison-title" class="text-3xl font-semibold tracking-tight">
          {{ t('comparison.title', { product: siteName }) }}
        </h2>
        <p class="mt-4 max-w-2xl text-muted-foreground">{{ t('comparison.text') }}</p>
        <UiButton as-child variant="outline" class="mt-4">
          <a :href="`${href}${docsPrefix}/guides/comparison`">{{ t('comparison.link') }}<ArrowRight aria-hidden="true" /></a>
        </UiButton>
      </div>
    </section>

    <section class="border-b" aria-labelledby="license-title">
      <div class="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <h2 id="license-title" class="text-3xl font-semibold tracking-tight">{{ t('license.title') }}</h2>
        <div class="mt-8 grid gap-6 md:grid-cols-2">
          <div class="flex gap-3">
            <Scale class="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />
            <p>{{ t('license.text', { product: siteName }) }}</p>
          </div>
          <div class="flex gap-3">
            <ShieldCheck class="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />
            <p>{{ t('license.security', { product: siteName }) }}</p>
          </div>
        </div>
      </div>
    </section>

    <section aria-labelledby="cta-title">
      <div class="mx-auto max-w-3xl px-4 py-14 text-center sm:px-6 sm:py-20">
        <h2 id="cta-title" class="text-3xl font-semibold tracking-tight">{{ t('cta.title', { product: siteName }) }}</h2>
        <div class="mx-auto mt-8 max-w-xl text-left">
          <CommandSwitch :variants="installVariants" :label="t('install.label')" />
        </div>
        <div v-for="href in links.docs" :key="href" :data-ss-any="href" class="mt-8 flex justify-center">
          <UiButton as-child size="lg">
            <a :href="href">{{ t('hero.docs') }}<ArrowRight aria-hidden="true" /></a>
          </UiButton>
        </div>
      </div>
    </section>
  </div>
</template>
