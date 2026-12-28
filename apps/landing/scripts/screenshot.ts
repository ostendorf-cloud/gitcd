// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

import { siteName } from '../shared/settings.ts'

// `task landing:screenshot`: makes the picture of the hero, a terminal window with the real output of gitcd.
//
// 1. It builds the CLI from this checkout.
// 2. It sets up a temporary home directory with two local bare repositories. A git setting rewrites
//    the address of GitHub to them, so nothing touches the network.
// 3. It runs a fixed sequence of commands and captures what they print on stdout. What they log on
//    stderr goes to the terminal of the person who runs the script and is not part of the picture.
// 4. It draws that text into a window frame with Playwright and writes public/img/screenshot.png.
//
// The text is the output of the program, not a drawing: only the temporary directory is replaced by
// `~`. The file is committed. Run the script again after a change of the output of a command.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync, appendFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

export const width = 1280
export const height = 720

const root = fileURLToPath(new URL('../../../', import.meta.url))
const outFile = fileURLToPath(new URL('../public/img/screenshot.png', import.meta.url))

const work = mkdtempSync(join(tmpdir(), 'gitcd-screenshot-'))
const home = join(work, 'home')
const remotes = join(work, 'remotes')
const binary = join(work, 'gitcd')

// A clean git environment: no identity from the machine of the person who runs the script.
const env: NodeJS.ProcessEnv = {
  PATH: process.env.PATH,
  HOME: home,
  USERPROFILE: home,
  GIT_CONFIG_GLOBAL: join(home, '.gitconfig'),
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_TERMINAL_PROMPT: '0',
  LC_ALL: 'C',
  NO_COLOR: '1',
}

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] })

try {
  execFileSync('go', ['build', '-o', binary, './cmd/gitcd'], { cwd: root, stdio: 'inherit' })
  mkdirSync(home, { recursive: true })
  git(home, 'config', '--global', 'init.defaultBranch', 'main')
  git(home, 'config', '--global', 'user.name', 'Screenshot')
  git(home, 'config', '--global', 'user.email', 'screenshot@example.org')
  git(home, 'config', '--global', `url.${remotes}/.insteadOf`, 'https://github.com/')
  for (const name of ['widget', 'gadget']) {
    const bare = join(remotes, 'acme', `${name}.git`)
    mkdirSync(bare, { recursive: true })
    git(bare, 'init', '--bare')
    const seed = join(work, `seed-${name}`)
    mkdirSync(seed)
    git(seed, 'init')
    writeFileSync(join(seed, 'README.md'), `# ${name}\n`)
    git(seed, 'add', '.')
    git(seed, 'commit', '-m', 'Initial commit')
    git(seed, 'push', bare, 'main')
  }
  writeFileSync(
    join(home, '.gitcd.yaml'),
    [
      'profiles:',
      '  work:',
      '    user.name: Jane Doe',
      '    user.email: jane@acme.example',
      'rules:',
      '  - host: github.com',
      '    owner: acme',
      '    profile: work',
      '',
    ].join('\n'),
  )

  const commands = [
    'gitcd clone github.com/acme/widget',
    'gitcd clone github.com/acme/gadget',
    'gitcd list',
    'gitcd status',
  ]
  const lines: { kind: 'prompt' | 'output'; text: string }[] = []
  let cwd = home
  for (const command of commands) {
    lines.push({ kind: 'prompt', text: command })
    if (command === 'gitcd status') {
      appendFileSync(join(home, 'Code/github.com/acme/widget/README.md'), 'More text.\n')
    }
    const run = spawnSync(binary, command.split(' ').slice(1), { cwd, env, encoding: 'utf8' })
    if (run.status !== 0) {
      throw new Error(`${command} failed: ${run.stderr}`)
    }
    process.stderr.write(run.stderr)
    const text = run.stdout.split(home).join('~')
    for (const line of text.split('\n').filter((item) => item.trim() !== '')) {
      lines.push({ kind: 'output', text: line })
    }
    if (command.startsWith('gitcd clone')) {
      cwd = run.stdout.trim() || cwd
    }
  }

  const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const body = lines
    .map((line) =>
      line.kind === 'prompt'
        ? `<div class="prompt"><span class="sign">$</span> ${escape(line.text)}</div>`
        : `<div class="output">${escape(line.text)}</div>`,
    )
    .join('\n')
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; }
    body { margin: 0; width: ${width}px; height: ${height}px; background: #dfe5ea; display: flex; align-items: center; justify-content: center; font-family: ui-monospace, 'DejaVu Sans Mono', 'Liberation Mono', Menlo, Consolas, monospace; }
    .window { width: 1200px; height: 640px; background: #181d22; color: #e9edf0; border-radius: 14px; overflow: hidden; box-shadow: 0 24px 60px rgb(20 30 40 / 0.35); display: flex; flex-direction: column; }
    .bar { height: 44px; background: #2a3138; display: flex; align-items: center; gap: 9px; padding: 0 18px; color: #aeb8c0; font-size: 15px; }
    .dot { width: 13px; height: 13px; border-radius: 50%; }
    .title { margin-left: 14px; }
    .content { padding: 22px 28px; font-size: 26px; line-height: 1.5; overflow: hidden; }
    .prompt, .output { white-space: pre; }
    .prompt { margin-top: 14px; }
    .prompt:first-child { margin-top: 0; }
    .sign { color: #4cc3cf; }
    .output { color: #b4bec6; }
  </style></head><body><div class="window">
    <div class="bar"><span class="dot" style="background:#ff5f57"></span><span class="dot" style="background:#febc2e"></span><span class="dot" style="background:#28c840"></span><span class="title">${siteName}</span></div>
    <div class="content">${body}</div>
  </div></body></html>`

  mkdirSync(join(outFile, '..'), { recursive: true })
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: { width, height } })
    await page.setContent(html)
    await page.screenshot({ path: outFile })
  } finally {
    await browser.close()
  }
  console.log(`screenshot: wrote ${outFile}`)
} finally {
  rmSync(work, { recursive: true, force: true })
}
