// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

import { expect, test } from '@playwright/test'

// The server of these tests has no setting: no imprint, no privacy policy, no documentation link
// and no source link. Their links are gone, and the rest of the page stays.
for (const code of ['en-US', 'de-DE']) {
  test(`${code}: leaves out the links of the settings that are empty`, async ({ page }) => {
    await page.goto(`/${code}/`)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    for (const text of ['github.com', 'docs.example.com', 'legal.example.com']) {
      await expect(page.locator(`a[href*="${text}"]`)).toHaveCount(0)
    }
    await expect(page.locator('#comparison-title')).toHaveCount(0)
    const header = page.getByRole('banner')
    await expect(header.getByRole('link')).toHaveCount(1)
    const footer = page.getByRole('contentinfo')
    await expect(footer.getByRole('link')).toHaveCount(0)
    await expect(footer.getByRole('navigation')).toHaveCount(0)
    await expect(footer.getByText(`© ${new Date().getFullYear()} Simon Ostendorf`)).toBeVisible()
    // No button to the documentation or to the repository, and no hint to the archives.
    await expect(page.getByRole('main').getByRole('link')).toHaveCount(0)
  })
}

test('the page holds no placeholder of the build', async ({ page }) => {
  const response = await page.goto('/en-US/')
  expect(await response!.text()).not.toContain('__ss_')
})
