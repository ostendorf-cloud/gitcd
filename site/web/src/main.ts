import { useTheme } from '@ostendorf-cloud/govue'
import { createSSRApp } from 'vue'

import App from './App.vue'
import { createSiteI18n } from './lib/language'
import { THEME_NAME } from './lib/theme'
import { localeOfPath, sourcePath, viewFor } from './site'
import './styles.css'

// The theme never varies. The mode starts at "system" and the visitor's own
// choice only overrides it once the header's theme switch changes it.
useTheme({ theme: THEME_NAME })

// The page is prerendered, so the app hydrates the markup of the served path.
// The language and the view come from that path alone, as they did at build.
const path = decodeURI(window.location.pathname)
const app = createSSRApp(App, { view: viewFor(sourcePath(path)) })
app.use(createSiteI18n(localeOfPath(path)))
app.mount('#app')
