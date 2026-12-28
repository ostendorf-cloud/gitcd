// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

import { glob, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { defineNuxtModule } from 'nuxt/kit'

// The languages of the site. It matches duxt.locales in app/app.config.ts.
const locales = ['en-US', 'de-DE']

// The layer writes a sitemap for every language of its theme, and copies preview pages with
// sample content into the files. The public image serves neither.
export default defineNuxtModule({
  meta: { name: 'fix-static-output' },
  setup(_options, nuxt) {
    nuxt.hook('nitro:init', (nitro) => {
      const publicDir = nitro.options.output.publicDir
      nitro.hooks.hook('prerender:done', async () => {
        await removeForeignSitemaps(publicDir)
        await writeRedirects(publicDir)
      })
      // The static files of the layer are copied when the build ends, after the prerender.
      nitro.hooks.hook('compiled', async () => {
        await rm(join(publicDir, 'devtools'), { recursive: true, force: true })
      })
    })
  },
})

/** Deletes the sitemaps of languages the site does not have and drops them from the index. */
async function removeForeignSitemaps(publicDir: string): Promise<void> {
  const folder = join(publicDir, '__sitemap__')
  for (const name of await readdir(folder)) {
    if (name.endsWith('.xml') && !locales.includes(name.slice(0, -'.xml'.length))) {
      await rm(join(folder, name))
    }
  }
  // The sitemap module writes the index twice.
  for (const name of ['sitemap.xml', 'sitemap_index.xml']) {
    const path = join(publicDir, name)
    const index = await readFile(path, 'utf8')
    await writeFile(
      path,
      index.replace(/\s*<sitemap>[\s\S]*?<\/sitemap>/g, (entry) => {
        const locale = /\/__sitemap__\/([^/<]+)\.xml/.exec(entry)?.[1]
        return locale === undefined || locales.includes(locale) ? entry : ''
      }),
    )
  }
}

// A static host serves each redirect as a document. Resolve section starts to the
// first page directly so an old English link needs only one navigation.
async function writeRedirects(publicDir: string): Promise<void> {
  // Duxt exports a Markdown twin for each public document. Derive the
  // compatibility paths from these files so new sections work automatically.
  const pages = new Set<string>()
  const starts = new Set(['/', '/de-DE'])
  for await (const file of glob('**/*.md', { cwd: publicDir })) {
    const path = '/' + file.replaceAll('\\', '/').slice(0, -3)
    pages.add(path)
    starts.add(path.slice(0, path.lastIndexOf('/')) || '/')
  }
  for (const route of [...pages, ...starts]) {
    const page = join(publicDir, route, 'index.html')
    const html = starts.has(route) ? await readFile(page, 'utf8') : ''
    const target = /<meta http-equiv="refresh" content="0; ?url=([^"]+)"/i.exec(html)?.[1] ?? route
    if (!/^\/[a-zA-Z0-9_/-]+$/.test(target) || !pages.has(target)) {
      throw new Error(`Invalid docs destination for ${route}: ${target}`)
    }
    const fallback = `<body><a href="${target}">${target}</a></body>`
    if (html && !html.includes('<a ')) {
      await writeFile(page, html.replace('</html>', fallback + '</html>'))
    }
    if (route === '/de-DE' || route.startsWith('/de-DE/')) continue
    const folder = join(publicDir, 'en-US', route)
    await mkdir(folder, { recursive: true })
    await writeFile(
      join(folder, 'index.html'),
      `<!doctype html><html><head><meta http-equiv="refresh" content="0; url=${target}"></head>${fallback}</html>`,
    )
  }
}
