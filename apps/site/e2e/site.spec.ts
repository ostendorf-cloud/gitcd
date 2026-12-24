// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const locales = [
  {
    code: 'en-US',
    title: 'Every clone in a predictable place, with the right identity',
    docs: 'Documentation',
    installGuide: 'install guide',
    language: /^Language: English/,
    flagMark: '#3c3b6e',
    imprint: /Imprint/,
    privacy: /Privacy/,
    source: 'Source code',
    sections: ['What gitcd does', 'How it works', 'Open source, nothing to host', 'Install gitcd'],
    otherName: 'Deutsch',
    otherPath: '/de-DE/',
  },
  {
    code: 'de-DE',
    title: 'Jeder Klon an einem vorhersehbaren Ort, mit der richtigen Identität',
    docs: 'Dokumentation',
    installGuide: 'Installationsanleitung',
    language: /^Sprache: Deutsch/,
    flagMark: '#dd0000',
    imprint: /Impressum/,
    privacy: /Datenschutz/,
    source: 'Quellcode',
    sections: ['Was gitcd macht', 'So funktioniert es', 'Open Source, nichts zu hosten', 'gitcd installieren'],
    otherName: 'English',
    otherPath: '/en-US/',
  },
]

const themes = ['light', 'dark'] as const
const sizes = [
  { name: '1440', width: 1440, height: 900 },
  { name: '360', width: 360, height: 740 },
] as const

for (const locale of locales) {
  test.describe(locale.code, () => {
    test('shows the headline and the sections in order', async ({ page }) => {
      await page.goto(`/${locale.code}/`)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(locale.title)
      const headings = await page.getByRole('main').getByRole('heading', { level: 2 }).allTextContents()
      expect(headings.slice(0, 4)).toEqual(locale.sections)
    })

    test('has the header in the order of the skill, with the flag of the language', async ({ page }) => {
      await page.goto(`/${locale.code}/`)
      const header = page.getByRole('banner')
      const items = header.getByRole('navigation').locator('a, button')
      // Documentation, language, color mode (three buttons), repository.
      await expect(items.first()).toHaveText(locale.docs)
      await expect(items.nth(1)).toHaveAccessibleName(locale.language)
      await expect(items.last()).toHaveAttribute('href', 'https://github.com/example/site')
      const language = header.getByRole('button', { name: locale.language })
      await expect(language.locator(`svg rect[fill="${locale.flagMark}"]`)).toHaveCount(1)
    })

    test('links the documentation, the repository, the imprint and the privacy policy to the settings', async ({
      page,
    }) => {
      await page.goto(`/${locale.code}/`)
      const header = page.getByRole('banner')
      await expect(header.getByRole('link', { name: locale.docs })).toHaveAttribute('href', 'https://docs.example.com')
      await expect(page.getByRole('main').getByRole('link', { name: locale.installGuide })).toHaveAttribute(
        'href',
        'https://docs.example.com/getting-started/install',
      )
      const footer = page.getByRole('contentinfo')
      await expect(footer.getByRole('link', { name: locale.imprint })).toHaveAttribute(
        'href',
        'https://legal.example.com/imprint',
      )
      await expect(footer.getByRole('link', { name: locale.privacy })).toHaveAttribute(
        'href',
        'https://legal.example.com/privacy',
      )
      await expect(footer.getByRole('link', { name: locale.source })).toHaveAttribute(
        'href',
        'https://github.com/example/site',
      )
      await expect(footer.getByText(`© ${new Date().getFullYear()} Simon Ostendorf`)).toBeVisible()
    })

    test('switches the install way and the shell', async ({ page }) => {
      await page.goto(`/${locale.code}/`)
      const hero = page.getByRole('region').first()
      await expect(hero.getByText('brew install ostendorf-cloud/tap/gitcd')).toBeVisible()
      await expect(async () => {
        await hero.getByRole('tab', { name: 'winget' }).click()
        await expect(hero.getByText('winget install OstendorfCloud.gitcd')).toBeVisible({ timeout: 1000 })
      }).toPass({ timeout: 15_000 })
      await page.getByRole('tab', { name: 'fish' }).click()
      await expect(page.getByText('gitcd shell-init fish | source')).toBeVisible()
    })

    for (const theme of themes) {
      for (const size of sizes) {
        test(`has no accessibility finding and no sideways scroll in the ${theme} theme at ${size.name}px`, async ({
          page,
        }, testInfo) => {
          await page.setViewportSize({ width: size.width, height: size.height })
          await page.addInitScript((value) => window.localStorage.setItem('ui-color-mode', value), theme)
          await page.goto(`/${locale.code}/`)
          await expect(page.locator(theme === 'dark' ? 'html.dark' : 'html:not(.dark)')).toHaveCount(1)
          const result = await new AxeBuilder({ page }).analyze()
          expect(result.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([])
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          )
          expect(overflow).toBeLessThanOrEqual(0)
          // The screenshots of the pull request: both locales, both modes, both widths.
          await page.screenshot({
            path: testInfo.outputPath(`${locale.code}-${theme}-${size.name}.png`),
            fullPage: true,
          })
        })
      }
    }

    test('keeps the page when the language is switched, and the flag after a reload', async ({ page }) => {
      await page.goto(`/${locale.code}/`)
      // The page is prerendered, so a click before the page has loaded opens nothing: try again until it does.
      await expect(async () => {
        await page.getByRole('button', { name: locale.language }).click()
        await expect(page.getByRole('menuitemradio', { name: locale.otherName })).toBeVisible({ timeout: 1000 })
      }).toPass({ timeout: 15_000 })
      await page.getByRole('menuitemradio', { name: locale.otherName }).click()
      await expect(page).toHaveURL(new RegExp(`${locale.otherPath.replace(/\/$/, '')}/?$`))
      await page.reload()
      const other = locales.find((item) => item.code !== locale.code)!
      await expect(page.getByRole('banner').getByRole('button', { name: other.language })).toBeVisible()
      await expect(page.getByRole('banner').locator(`svg rect[fill="${other.flagMark}"]`)).toHaveCount(1)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(other.title)
    })

    test('does not shift the layout when the screenshot arrives', async ({ page }) => {
      await page.addInitScript(() => {
        ;(window as unknown as { shifts: number }).shifts = 0
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) {
            if (!entry.hadRecentInput) (window as unknown as { shifts: number }).shifts += entry.value
          }
        }).observe({ type: 'layout-shift', buffered: true })
      })
      await page.goto(`/${locale.code}/`, { waitUntil: 'networkidle' })
      const picture = page.getByRole('img', { name: /./ }).first()
      await expect(picture).toHaveAttribute('width', '1280')
      await expect(picture).toHaveAttribute('height', '720')
      const shifts = await page.evaluate(() => (window as unknown as { shifts: number }).shifts)
      expect(shifts).toBeLessThan(0.01)
    })
  })
}

test('the root leads to a language page', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/en-US$/)
})

test('the theme control switches to dark and keeps the choice after a reload', async ({ page }) => {
  await page.goto('/en-US/')
  const group = page.getByRole('group', { name: 'Theme' })
  // The control is drawn in the browser: wait until it is there.
  await expect(group).toBeVisible()
  await expect(group.getByRole('button', { name: 'System' })).toHaveAttribute('aria-pressed', 'true')
  await group.getByRole('button', { name: 'Dark' }).click()
  await expect(page.locator('html.dark')).toHaveCount(1)
  await page.reload()
  await expect(page.locator('html.dark')).toHaveCount(1)
  await expect(page.getByRole('group', { name: 'Theme' }).getByRole('button', { name: 'Dark' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('no request leaves to another origin on load', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin
  const foreign: string[] = []
  page.on('request', (request) => {
    const url = request.url()
    if (!url.startsWith('data:') && !url.startsWith('blob:') && new URL(url).origin !== origin) {
      foreign.push(url)
    }
  })
  for (const code of ['en-US', 'de-DE']) {
    await page.goto(`/${code}/`, { waitUntil: 'networkidle' })
  }
  expect(foreign).toEqual([])
})

test('the site stores only the choice of the theme and of the language', async ({ page, context }) => {
  await page.goto('/en-US/')
  const group = page.getByRole('group', { name: 'Theme' })
  await expect(group).toBeVisible()
  await group.getByRole('button', { name: 'Dark' }).click()
  await expect(async () => {
    await page.getByRole('button', { name: /^Language/ }).click()
    await expect(page.getByRole('menuitemradio', { name: 'Deutsch' })).toBeVisible({ timeout: 1000 })
  }).toPass({ timeout: 15_000 })
  await page.getByRole('menuitemradio', { name: 'Deutsch' }).click()
  await expect(page).toHaveURL(/\/de-DE\/?$/)
  const keys = await page.evaluate(() => Object.keys(window.localStorage).sort())
  expect(keys).toEqual(['ui-color-mode'])
  const cookies = (await context.cookies()).map((cookie) => cookie.name)
  expect(cookies).toEqual(['gitcd_locale'])
})

test('an unknown address answers 404 with the page of the site', async ({ page }) => {
  const response = await page.goto('/no-such-page')
  expect(response?.status()).toBe(404)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found')
})
