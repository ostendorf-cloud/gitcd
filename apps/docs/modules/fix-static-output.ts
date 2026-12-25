// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

import { readdir, readFile, rm, writeFile } from 'node:fs/promises'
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
