// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

import { expect, test } from '@playwright/test'

test('switch languages on Install after following an English-prefixed link', async ({ page }) => {
  const install = '/getting-started/install'
  const checkInstall = async (german: boolean) => {
    await expect(page).toHaveURL((german ? '/de-DE' : '') + install)
    await expect(page.locator('html')).toHaveAttribute('lang', german ? 'de-DE' : 'en-US')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(german ? 'Installation' : 'Install')
    await expect(page.getByRole('heading', { name: 'Homebrew', exact: true })).toBeVisible()
  }

  await page.goto('/en-US' + install)
  await checkInstall(false)
  for (const german of [true, false]) {
    await page.getByRole('button', { name: /language|Sprache/i }).click()
    await page.getByRole('menuitem', { name: german ? /Deutsch/ : /English/ }).click()
    await checkInstall(german)
  }
})

test.describe('static entry pages', () => {
  test.use({ javaScriptEnabled: false })

  for (const prefix of ['', '/de-DE']) {
    test(`follow ${prefix}/ without scripts`, async ({ page }) => {
      await page.goto(prefix + '/')
      await expect(page).toHaveURL(prefix + '/getting-started/what-is-gitcd')
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(prefix ? 'Was ist GitCD?' : 'What is GitCD?')
      await expect(page.locator('main a[href$="/guides/comparison"]').first())
        .toHaveAttribute('href', prefix + '/guides/comparison')
    })
  }
})
