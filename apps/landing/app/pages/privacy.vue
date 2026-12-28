<!-- Copyright 2026 Simon Ostendorf -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { siteName } from '../../shared/settings'
import {
  cloudflarePlaceholder,
  hetznerDatabaseBackupDaysPlaceholder,
  hetznerFileBackupDaysPlaceholder,
  hetznerFileLockDaysPlaceholder,
  hetznerHostingPlaceholder,
  hetznerMailPlaceholder,
  selfHostingPlaceholder,
} from '#ui/operator'
import { operator } from '../legal/operator'
import { siteStorage } from '../legal/text'

// The shared blocks in the order of the library. The deployment chooses the blocks on hosting,
// Cloudflare and mail. The one text of this site is what the browser stores for it.
const { t, locale } = useI18n()
const switchLocalePath = useSwitchLocalePath()
useLegalHead('/privacy', () => t('privacy.title'), () => t('privacy.description', { product: siteName }))
</script>

<template>
  <CustomLegalPage
    :title="t('privacy.title')"
    :locale="locale"
    :operator="operator"
    :missing-label="t('legal.missing')"
    :german-to="switchLocalePath('de-DE')"
  >
    <LegalHosting
      :locale="locale"
      :self-hosting="selfHostingPlaceholder"
      :hetzner-hosting="hetznerHostingPlaceholder"
    />
    <LegalCloudflare :locale="locale" :cloudflare="cloudflarePlaceholder" />
    <LegalCopies
      :locale="locale"
      :database-backup-days="hetznerDatabaseBackupDaysPlaceholder"
      :file-backup-days="hetznerFileBackupDaysPlaceholder"
      :file-lock-days="hetznerFileLockDaysPlaceholder"
      :files="t('privacy.files')"
    />
    <LegalController :locale="locale" :operator="operator" />
    <LegalRights :locale="locale" />
    <LegalEncryption :locale="locale" :cloudflare="cloudflarePlaceholder" />
    <LegalLocalStorage :locale="locale">
      <p v-for="paragraph in siteStorage[locale]" :key="paragraph">{{ paragraph }}</p>
    </LegalLocalStorage>
    <LegalServerLogs
      :locale="locale"
      :self-hosting="selfHostingPlaceholder"
      :hetzner-hosting="hetznerHostingPlaceholder"
    />
    <LegalContact :locale="locale" :hetzner-mail="hetznerMailPlaceholder" />
  </CustomLegalPage>
</template>
