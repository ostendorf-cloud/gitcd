// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

// The commands the page shows. They are the lines of README.md and docs/01.getting-started/1.install.md, and
// tests/content.test.ts compares them with those files.

export const installWays = [
  { id: 'homebrew', command: 'brew install ostendorf-cloud/tap/gitcd' },
  { id: 'winget', command: 'winget install OstendorfCloud.gitcd' },
  { id: 'source', command: 'mise trust\nmise install\ntask build' },
] as const
export type InstallId = (typeof installWays)[number]['id']

export const shells = [
  { id: 'zsh', file: '~/.zshrc', command: 'eval "$(gitcd shell-init zsh)"' },
  { id: 'bash', file: '~/.bashrc', command: 'eval "$(gitcd shell-init bash)"' },
  { id: 'fish', file: '~/.config/fish/config.fish', command: 'gitcd shell-init fish | source' },
  { id: 'pwsh', file: '$PROFILE', command: 'Invoke-Expression (gitcd shell-init pwsh | Out-String)' },
] as const

export const cloneCommand = 'gitcd clone github.com/acme/widget'
export const cdCommand = 'gitcd cd widget'
