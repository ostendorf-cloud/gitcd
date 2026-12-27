// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

// `task landing:og-images`: makes the picture for link previews, one for each language.
//
// A link preview wants a picture of 1200 by 630 pixels from the own origin. The picture shows the
// name and the headline, drawn as SVG and saved as PNG. The texts come from the message files, so the
// picture says what the page says. The files are committed: a build needs no font. Run it again
// after the name or the headline changed.
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { locales } from '../shared/settings.ts'
import { ogHeight, ogName, ogWidth } from '../shared/og.ts'

const outDir = fileURLToPath(new URL('../public/og', import.meta.url))
const localeDir = fileURLToPath(new URL('../i18n/locales', import.meta.url))

// The colors of the light theme of the page. This script is the only place besides the token file.
const background = '#ffffff'
const foreground = '#0d1b1d'
const accent = '#00656e'
const muted = '#436164'

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// The headline is long: it is split at the space nearest to the middle into two lines.
function lines(text: string): string[] {
  if (text.length <= 36) return [text]
  const middle = text.length / 2
  const spaces = [...text.matchAll(/ /g)].map((match) => match.index)
  const at = spaces.reduce((best, index) => (Math.abs(index - middle) < Math.abs(best - middle) ? index : best))
  return [text.slice(0, at), text.slice(at + 1)]
}

function svg(name: string, headline: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ogWidth}" height="${ogHeight}" viewBox="0 0 ${ogWidth} ${ogHeight}" font-family="-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif">
<defs>
<radialGradient id="glow" cx="0.15" cy="0" r="0.8"><stop offset="0" stop-color="${accent}" stop-opacity="0.18"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient>
</defs>
<rect width="${ogWidth}" height="${ogHeight}" fill="${background}"/>
<rect width="${ogWidth}" height="${ogHeight}" fill="url(#glow)"/>
<rect x="96" y="232" width="96" height="8" rx="4" fill="${accent}"/>
<text x="96" y="352" font-size="104" font-weight="700" fill="${foreground}">${escape(name)}</text>
${lines(headline)
  .map((line, index) => `<text x="96" y="${432 + index * 56}" font-size="44" fill="${muted}">${escape(line)}</text>`)
  .join('\n')}
</svg>`
}

await mkdir(outDir, { recursive: true })
for (const locale of locales) {
  const messages = JSON.parse(await readFile(join(localeDir, `${locale}.json`), 'utf8')) as {
    app: { name: string }
    hero: { title: string }
  }
  const target = join(outDir, ogName(locale))
  await sharp(Buffer.from(svg(messages.app.name, messages.hero.title))).png({ compressionLevel: 9 }).toFile(target)
  console.log(`og-image: ${locale} -> ${target}`)
}
