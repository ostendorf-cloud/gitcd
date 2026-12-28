// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

import { releaseBase } from './settings.ts'

function unixDownload(os: 'darwin' | 'linux') {
  return `(
  case "$(uname -m)" in
    x86_64) arch=amd64 ;;
    arm64|aarch64) arch=arm64 ;;
    *) echo "Unsupported CPU" >&2; exit 1 ;;
  esac
  archive="gitcd_${os}_\${arch}.tar.gz"
  curl -fLSsO "${releaseBase}/$archive" &&
    tar -xzf "$archive"
)`
}

const windowsDownload = `& {
  $arch = switch ([System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture) {
    'X64' { 'amd64' }
    'Arm64' { 'arm64' }
    default { throw 'Unsupported CPU' }
  }
  $archive = "gitcd_windows_\${arch}.zip"
  Invoke-WebRequest "${releaseBase}/$archive" -OutFile $archive -ErrorAction Stop
  Expand-Archive $archive -DestinationPath .
}`

export const installWays = [
  { id: 'homebrew', command: 'brew install ostendorf-cloud/tap/gitcd' },
  { id: 'macos', command: unixDownload('darwin') },
  { id: 'linux', command: unixDownload('linux') },
  { id: 'windows', command: windowsDownload },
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
