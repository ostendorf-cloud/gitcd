// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

import { spawnSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { cdCommand, cloneCommand, installWays, shells } from '../shared/content'
import { locales } from '../shared/settings'

// The content of the page: the texts in both languages and the commands, which must be the ones
// of the README and of docs/01.getting-started/1.install.md.
const localeDir = new URL('../i18n/locales/', import.meta.url).pathname
const messages = (locale: string) => JSON.parse(readFileSync(join(localeDir, `${locale}.json`), 'utf8'))
const repoFile = (name: string) => readFileSync(new URL(`../../../${name}`, import.meta.url), 'utf8')
const readme = repoFile('README.md')
const install = repoFile('docs/01.getting-started/1.install.md')

/** The text of the first fenced block below a heading of a Markdown file. */
function blockUnder(markdown: string, heading: string): string {
  const start = markdown.indexOf(`\n${heading}\n`)
  expect(start, `heading ${heading}`).toBeGreaterThan(-1)
  const open = markdown.indexOf('```', start)
  const from = markdown.indexOf('\n', open) + 1
  return markdown.slice(from, markdown.indexOf('```', from))
}

// Execute the displayed commands offline. Only the CPU probe and external tools are stubs.
function download(command: string, cpu: string, fail = false) {
  if (command.includes('Invoke-WebRequest')) {
    const script = `
      function Invoke-WebRequest($url, $OutFile, $ErrorAction) {
        Write-Output "$url $OutFile $ErrorAction"
        ${fail ? "throw 'download failed'" : ''}
      }
      function Expand-Archive($path, $DestinationPath) { Write-Output "expand $path $DestinationPath" }
      ${command.replace('[System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture', `'${cpu}'`)}
    `
    return spawnSync('pwsh', ['-NoProfile', '-Command', script], { encoding: 'utf8' })
  }
  return spawnSync('sh', ['-c', `
    uname() { echo "${cpu}"; }
    curl() { echo "$*"; return ${fail ? 1 : 0}; }
    tar() { echo "tar $*"; }
    ${command}
  `], { encoding: 'utf8' })
}

describe('the install commands', () => {
  const [brew, mac, linux, windows] = installWays
  it('matches the README and both installation guides', () => {
    expect(installWays.map(way => way.id)).toEqual(['homebrew', 'macos', 'linux', 'windows'])
    expect(readme).toContain(brew.command)
    for (const guide of [install, repoFile('docs/de/01.getting-started/1.install.md')]) {
      expect(blockUnder(guide, '## Homebrew').split('\n')[0]).toBe(brew.command)
      for (const [heading, way] of [['macOS', mac], ['Linux', linux], ['Windows', windows]] as const) {
        expect(blockUnder(guide, `### ${heading}`).trim()).toBe(way.command)
      }
    }
  })

  // Published v0.3.1 assets, checked against .goreleaser.yaml on 2026-12-28.
  it.each([
    [mac, 'x86_64', 'gitcd_darwin_amd64.tar.gz'],
    [mac, 'arm64', 'gitcd_darwin_arm64.tar.gz'],
    [linux, 'x86_64', 'gitcd_linux_amd64.tar.gz'],
    [linux, 'aarch64', 'gitcd_linux_arm64.tar.gz'],
    [windows, 'X64', 'gitcd_windows_amd64.zip'],
    [windows, 'Arm64', 'gitcd_windows_arm64.zip'],
  ] as const)('downloads and extracts %s for %s', (way, cpu, archive) => {
    const result = download(way.command, cpu)
    expect(result.status, result.stderr).toBe(0)
    const url = `https://github.com/ostendorf-cloud/gitcd/releases/latest/download/${archive}`
    expect(result.stdout.trim().split(/\r?\n/)).toEqual(archive.endsWith('.zip')
      ? [`${url} ${archive} Stop`, `expand ${archive} .`]
      : [`-fLSsO ${url}`, `tar -xzf ${archive}`])
  })

  for (const way of [mac, linux, windows]) {
    it(`stops on an unsupported CPU or download error on ${way.id}`, () => {
      const unsupported = download(way.command, 'mips')
      expect(unsupported.status).not.toBe(0)
      expect(unsupported.stdout).toBe('')
      const failed = download(way.command, way === windows ? 'X64' : 'x86_64', true)
      expect(failed.status).not.toBe(0)
      expect(failed.stdout).toContain('https://')
      expect(failed.stdout).not.toMatch(/tar -|expand /)
    }, 15000)
  }
})

describe('the shell commands', () => {
  it('equal the lines of docs/03.reference/1.commands.md and docs/02.guides/1.examples.md', () => {
    const docs = repoFile('docs/03.reference/1.commands.md') + repoFile('docs/02.guides/1.examples.md')
    for (const shell of shells) {
      if (shell.id === 'bash') {
        // docs/02.guides/1.examples.md names bash with zsh: "# ~/.zshrc or ~/.bashrc".
        expect(docs).toContain('~/.zshrc or ~/.bashrc')
        expect(docs).toContain(shell.command.replace('bash', 'zsh'))
      } else {
        expect(docs).toContain(shell.command)
      }
    }
  })

  it('equal the quick start of the README', () => {
    expect(readme).toContain(cloneCommand)
    expect(readme).toContain(cdCommand)
    expect(readme).toContain('eval "$(gitcd shell-init zsh)"')
  })
})

describe('the message files', () => {
  it('have a file for every locale of the site', () => {
    const files = readdirSync(localeDir)
      .map((name) => name.replace(/\.json$/, ''))
      .sort()
    expect(files).toEqual([...locales].sort())
  })

  it('carry the tagline of the README in the lead', () => {
    expect(readme.toLowerCase()).toContain(
      'clones repositories into a predictable path layout, applies a git identity per remote and jumps to any of them from the shell',
    )
    expect(messages('en-US').hero.lead.toLowerCase()).toContain(
      'clones repositories into a predictable path layout, applies a git identity per remote and jumps to any of them from the shell',
    )
  })

  it('invite readers to compare the tools in both languages', () => {
    for (const locale of locales) {
      expect(messages(locale).comparison.link).toContain('ghq')
      expect(messages(locale).comparison.title).toContain('{product}')
    }
  })

  it('speak to the reader as du in German', () => {
    expect(messages('de-DE').steps.install.text).toMatch(/Wähle/)
    expect(JSON.stringify(messages('de-DE'))).not.toMatch(/\bSie\b|\bIhr(e|en)?\b/)
  })

  it('have the texts of the page for an unknown address', () => {
    expect(messages('en-US').error.title).toBe('Page not found')
    expect(messages('de-DE').error.title).toBe('Seite nicht gefunden')
  })

  it('have the copyright line with the year as a placeholder', () => {
    for (const locale of locales) {
      expect(messages(locale).footer.copyright).toBe('© {year} Simon Ostendorf')
    }
  })
})
