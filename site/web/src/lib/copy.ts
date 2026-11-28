import type { LocaleCode } from '@ostendorf-cloud/govue'

import type { DocSlug } from '../site'

/** The texts of the site's own pages and chrome. The documentation bodies come
 *  from the repository's Markdown and stay English. */
export interface Copy {
  brand: string
  navLabel: string
  home: string
  nav: Record<DocSlug, string>
  install: string
  source: string
  onThisPage: string
  docsEnglish: string
  note: string
  notFoundTitle: string
  notFoundText: string
  notFoundBack: string
  homeTitle: string
  homeDescription: string
  docDescription: Record<DocSlug, string>
  imprintTitle: string
  privacyTitle: string
  legalDescription: string
}

const year = new Date().getFullYear()

export const copy: Record<LocaleCode, Copy> = {
  de: {
    brand: 'gitcd',
    navLabel: 'Hauptnavigation',
    home: 'Start',
    nav: {
      install: 'Installation',
      examples: 'Beispiele',
      commands: 'Befehle',
      configuration: 'Konfiguration',
    },
    install: 'Installieren',
    source: 'Quellcode auf GitHub',
    onThisPage: 'Auf dieser Seite',
    docsEnglish: 'Die Dokumentation ist auf Englisch.',
    note: `© ${year} Simon Ostendorf`,
    notFoundTitle: 'Seite nicht gefunden',
    notFoundText: 'Diese Seite gibt es nicht. Die Startseite führt zur Dokumentation.',
    notFoundBack: 'Zur Startseite',
    homeTitle: 'gitcd: Repositories klonen, Identität pro Remote, Sprung per Shell',
    homeDescription:
      'gitcd klont Repositories in ein vorhersehbares Pfadlayout, setzt pro Remote ein Git-Profil und springt aus der Shell in jedes davon.',
    docDescription: {
      install: 'So installieren Sie gitcd und richten die Shell-Integration ein.',
      examples: 'Beispiele für Klonen, Profile pro Remote und die Shell-Integration.',
      commands: 'Referenz aller gitcd-Befehle, Optionen und Exit-Codes.',
      configuration:
        'Referenz der Konfigurationsdatei von gitcd: Pfadlayout, Hosts, Profile und Regeln.',
    },
    imprintTitle: 'Impressum',
    privacyTitle: 'Datenschutzerklärung',
    legalDescription: 'Rechtliche Angaben zu gitcd.ostendorf.cloud.',
  },
  en: {
    brand: 'gitcd',
    navLabel: 'Main navigation',
    home: 'Home',
    nav: {
      install: 'Install',
      examples: 'Examples',
      commands: 'Commands',
      configuration: 'Configuration',
    },
    install: 'Install',
    source: 'Source on GitHub',
    onThisPage: 'On this page',
    docsEnglish: '',
    note: `© ${year} Simon Ostendorf`,
    notFoundTitle: 'Page not found',
    notFoundText: 'This page does not exist. The start page leads to the documentation.',
    notFoundBack: 'Back to the start page',
    homeTitle: 'gitcd: clone repositories, one identity per remote, jump from the shell',
    homeDescription:
      'gitcd clones repositories into a predictable path layout, applies a git identity profile per remote and jumps to any of them from the shell.',
    docDescription: {
      install: 'How to install gitcd and set up the shell integration.',
      examples: 'Worked examples for cloning, the profile per remote and the shell integration.',
      commands: 'Reference of every gitcd command, flag and exit code.',
      configuration:
        'Reference of the gitcd configuration file: path layout, hosts, profiles and rules.',
    },
    imprintTitle: 'Imprint',
    privacyTitle: 'Privacy statement',
    legalDescription: 'Legal information about gitcd.ostendorf.cloud.',
  },
}
