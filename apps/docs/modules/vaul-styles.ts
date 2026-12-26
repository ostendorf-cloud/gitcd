// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

import { addVitePlugin, defineNuxtModule } from 'nuxt/kit'

const styleId = 'virtual:vaul-vue.css'
// The statement at the start of the bundle of vaul-vue that adds its styles to the page.
const injection = /^\(function\(\)\{"use strict";.*?createTextNode\('([^'\\]*)'\).*?\}\)\(\);\n/

// A rule with an invalid selector. A browser ignores it, the minifier of the build stops at it.
const invalidRule = '@media (pointer: fine){[data-vaul-handle-hitarea]:{width:100%;height:100%}}'

// vaul-vue, the drawer library of the layer, adds a <style> element from its script. The
// Content-Security-Policy of the image blocks it, because no page holds that style. This module
// moves the styles into a style sheet of the build, which the policy allows.
export default defineNuxtModule({
  meta: { name: 'vaul-styles' },
  setup() {
    let styles = ''
    addVitePlugin({
      name: 'vaul-styles',
      enforce: 'pre',
      resolveId: (id) => (id === styleId ? `\0${styleId}` : undefined),
      load: (id) => (id === `\0${styleId}` ? styles : undefined),
      transform(code, id) {
        if (!/\/vaul-vue\/dist\/index\.js$/.test(id)) return
        const match = injection.exec(code)
        if (!match) {
          return this.error('vaul-vue adds its styles in a new way: update or remove modules/vaul-styles.ts')
        }
        styles = match[1]!.replace(invalidRule, '')
        return { code: `import '${styleId}';\n${code.slice(match[0].length)}`, map: null }
      },
    })
  },
})
