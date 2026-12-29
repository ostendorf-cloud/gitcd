// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

import { installWays } from '../shared/content'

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
    source: 'GitHub',
    sections: ['What GitCD does', 'How it works', 'When is GitCD useful?', 'Open source, nothing to host', 'Install GitCD'],
    otherName: 'Deutsch',
    otherPath: '/de-DE/',
  },
  {
    code: 'de-DE',
    title: 'Jeder Klon am richtigen Ort, mit der passenden Git-Identität',
    docs: 'Dokumentation',
    installGuide: 'Installationsanleitung',
    language: /^Sprache: Deutsch/,
    flagMark: '#dd0000',
    imprint: /Impressum/,
    privacy: /Datenschutz/,
    source: 'GitHub',
    sections: ['Was GitCD macht', 'So funktioniert es', 'Wann lohnt sich GitCD?', 'Open Source für die Kommandozeile', 'GitCD installieren'],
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
      await expect(page).toHaveTitle(/GitCD/)
      await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute('content', 'GitCD')
      await expect(page.getByRole('banner')).toContainText('GitCD')
      await expect(page.getByRole('contentinfo')).toContainText('GitCD')
      const headings = await page.getByRole('main').getByRole('heading', { level: 2 }).allTextContents()
      expect(headings).toEqual(locale.sections)
    })

    test('has the header in the order of the skill, with the flag of the language', async ({ page }) => {
      await page.goto(`/${locale.code}/`)
      const header = page.getByRole('banner')
      const items = header.locator('a, button')
      // Home, documentation, language, theme, repository.
      await expect(items.nth(1)).toHaveText(locale.docs)
      await expect(items.nth(2)).toHaveAccessibleName(locale.language)
      await expect(items.last()).toHaveAttribute('href', 'https://github.com/example/site')
      const language = header.getByRole('button', { name: locale.language })
      await expect(language.locator(`svg rect[fill="${locale.flagMark}"]`)).toHaveCount(1)
    })

    test('links the documentation, the repository, the imprint and the privacy policy to the settings', async ({
      page,
    }) => {
      await page.goto(`/${locale.code}/`)
      const header = page.getByRole('banner')
      await expect(header.getByRole('link', { name: locale.docs })).toHaveAttribute('href', `https://docs.example.com${locale.code === 'de-DE' ? '/de-DE' : ''}`)
      await expect(page.getByRole('main').getByRole('link', { name: locale.installGuide })).toHaveAttribute(
        'href',
        `https://docs.example.com${locale.code === 'de-DE' ? '/de-DE' : ''}/getting-started/install`,
      )
      await expect(page.getByRole('link', { name: /ghq/ })).toHaveAttribute(
        'href',
        `https://docs.example.com${locale.code === 'de-DE' ? '/de-DE' : ''}/guides/comparison`,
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
      for (const section of ['hero', 'cta']) {
        const region = page.locator(`[aria-labelledby="${section}-title"]`)
        const tabs = region.getByRole('tab')
        await expect(tabs).toHaveText(['Homebrew', 'macOS', 'Linux', 'Windows'])
        for (const [index, way] of installWays.entries()) {
          await expect(async () => {
            await tabs.nth(index).click()
            await expect(region.getByRole('tabpanel').locator('code')).toHaveText(way.command, { timeout: 1000 })
          }).toPass({ timeout: 15_000 })
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
        }
      }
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


test('the color mode control switches to dark and keeps the choice', async ({ page }) => {
  await page.goto('/en-US')
  // The page is prerendered, so a click before the page has loaded opens nothing: try again until it does.
  await expect(async () => {
    await page.getByRole('button', { name: /^Theme/ }).click()
    await expect(page.getByRole('menuitemradio', { name: 'Dark' })).toBeVisible({ timeout: 1000 })
  }).toPass({ timeout: 15_000 })
  await page.getByRole('menuitemradio', { name: 'Dark' }).click()
  await expect(page.locator('html.dark')).toHaveCount(1)
  await page.reload()
  await expect(page.locator('html.dark')).toHaveCount(1)
  await expect(page.locator('html')).toHaveAttribute('data-theme-preference', 'dark')
  expect(await page.evaluate(() => localStorage.getItem('ui-color-mode'))).toBe('dark')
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

test('an unknown address answers 404 with the page of the site', async ({ page }) => {
  const response = await page.goto('/no-such-page')
  expect(response?.status()).toBe(404)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found')
})
