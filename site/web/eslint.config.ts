import prettier from '@vue/eslint-config-prettier'
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'
import pluginVue from 'eslint-plugin-vue'

const config: ReturnType<typeof defineConfigWithVueTs> = defineConfigWithVueTs(
  {
    name: 'gitcd-site/files',
    files: ['**/*.ts', '**/*.vue'],
  },
  {
    name: 'gitcd-site/ignores',
    ignores: ['dist/**', '.prerender-ssr/**', 'node_modules/**', 'src/generated/**'],
  },
  pluginVue.configs['flat/recommended'],
  vueTsConfigs.recommendedTypeChecked,
  prettier,
  {
    name: 'gitcd-site/rules',
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      // The page texts of the documentation are HTML rendered from the
      // repository's own Markdown at build time, never user input.
      'vue/no-v-html': 'off',
    },
  },
  {
    name: 'gitcd-site/tests',
    files: ['**/*.test.ts'],
    rules: {
      '@typescript-eslint/unbound-method': 'off',
      'vue/one-component-per-file': 'off',
    },
  },
)

export default config
