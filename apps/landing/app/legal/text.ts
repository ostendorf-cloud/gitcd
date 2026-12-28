// Content, all rights reserved. See NOTICE.

import { siteName } from '../../shared/settings.ts'

// What the browser stores for these sites beyond the shared text of the library: the landing page
// and the documentation. The German text is the binding one.
export const siteStorage = {
  'de-DE': [
    `Die Dokumentation von ${siteName} legt eigene Einträge im lokalen Speicher an. Schon beim ersten Aufruf speichert Ihr Browser unter „nuxt-color-mode“ die Farbdarstellung, unter „duxt:recent-pages“ die Adressen und Titel der bis zu fünf Seiten, die Sie zuletzt gelesen haben, und unter „duxt:announcements“ die Hinweise, die Sie geschlossen haben. Die zuletzt gelesenen Seiten zeigt die Suche an.`,
    'Wenn Sie die Suche öffnen, lädt Ihr Browser den Suchindex von unserem Server und speichert ihn unter Schlüsseln, die mit „content_collection_docs“ und „content_checksum_docs“ beginnen. Die Suche läuft in Ihrem Browser, und Ihre Suchbegriffe werden nicht an unseren Server gesendet.',
    'Auch diese Einträge werden nicht an unseren Server gesendet. Sie bleiben gespeichert, bis Sie sie in den Einstellungen Ihres Browsers löschen.',
  ],
  'en-US': [
    `The documentation of ${siteName} creates entries of its own in the local storage. From the first visit on, your browser stores the color scheme under "nuxt-color-mode", the addresses and titles of up to five pages you read last under "duxt:recent-pages", and the notices you have closed under "duxt:announcements". The search shows the pages you read last.`,
    'When you open the search, your browser loads the search index from our server and stores it under keys that start with "content_collection_docs" and "content_checksum_docs". The search runs in your browser, and your search terms are not sent to our server.',
    'These entries are not sent to our server either. They stay stored until you delete them in the settings of your browser.',
  ],
} as const
