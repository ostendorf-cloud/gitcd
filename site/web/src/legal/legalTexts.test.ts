import { render } from '@testing-library/vue'
import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import ImprintTextDe from './ImprintTextDe.vue'
import ImprintTextEn from './ImprintTextEn.vue'
import PrivacyTextDe from './PrivacyTextDe.vue'
import PrivacyTextEn from './PrivacyTextEn.vue'
import type { Operator } from '../lib/operator'
import { STORAGE } from './operator'

// The operator of the deployment is test data here, a reserved example domain and an invented
// street. The repository holds no real operator fact.
const OPERATOR = {
  name: 'Example Operator',
  street: 'Example Street 1',
  postalCode: '12345',
  city: 'Example City',
  country: 'Germany',
  phone: '+49 30 0000000',
  email: 'contact@example.org',
  vatId: 'DE000000000',
} satisfies Operator

// The texts follow the more.ostendorf.link texts, which follow the ostendorf.tech texts, adapted
// to what this site does. These tests pin the structure and the facts the adaptation rests on,
// so a later edit cannot drop a section or bring back one this site has no basis for. The
// server claims are pinned against the real handler in site/cmd/frontend/legal_test.go.

type Locale = 'de' | 'en'

const components = {
  imprint: { de: ImprintTextDe, en: ImprintTextEn },
  privacy: { de: PrivacyTextDe, en: PrivacyTextEn },
} as const

function renderText(
  page: 'imprint' | 'privacy',
  locale: Locale,
  operator: Operator | null = OPERATOR,
): HTMLElement {
  return render(components[page][locale], { props: { operator } }).container as HTMLElement
}

function textOf(
  page: 'imprint' | 'privacy',
  locale: Locale,
  operator: Operator | null = OPERATOR,
): string {
  return (renderText(page, locale, operator).textContent ?? '').replace(/\s+/g, ' ')
}

const locales: readonly Locale[] = ['de', 'en']
const pages = ['imprint', 'privacy'] as const

describe('the operator facts', () => {
  it.each(locales)('are left out of the imprint in %s while the operator is unknown', (locale) => {
    const html = renderText('imprint', locale, null).innerHTML
    expect(html).toContain('JavaScript')
    expect(html).not.toContain('<h2')
    expect(html).not.toContain('mailto:')
  })

  it.each(locales)('are left out of the privacy statement in %s while unknown', (locale) => {
    const html = renderText('privacy', locale, null).innerHTML
    expect(html).toContain('JavaScript')
    expect(html).not.toContain('mailto:')
    // The rest of the statement stays, only the controller block waits for the operator.
    expect(html).toContain('id="responsible"')
  })

  it.each(pages.flatMap((page) => locales.map((locale) => [page, locale] as const)))(
    'show a status line on the %s page in %s while the operator is unknown',
    (page, locale) => {
      const status = renderText(page, locale, null).querySelectorAll('[role="status"]')
      expect(status).toHaveLength(1)
      expect(status[0].textContent?.trim()).not.toBe('')
      expect(status[0].textContent).not.toContain(OPERATOR.name)
      expect(status[0].querySelector('a')).toBeNull()
    },
  )

  it.each(pages.flatMap((page) => locales.map((locale) => [page, locale] as const)))(
    'show no status line on the %s page in %s once the operator is known',
    (page, locale) => {
      expect(renderText(page, locale).querySelector('[role="status"]')).toBeNull()
    },
  )

  it.each(locales)('leave out the optional lines of the imprint in %s when unset', (locale) => {
    const bare: Operator = { ...OPERATOR, phone: undefined, vatId: undefined, country: undefined }
    const text = textOf('imprint', locale, bare)
    expect(text).toContain(OPERATOR.email)
    for (const absent of [OPERATOR.phone, OPERATOR.vatId, OPERATOR.country]) {
      expect(text).not.toContain(absent)
    }
    expect(text).not.toContain('Umsatzsteuer')
    expect(text).not.toContain('VAT ID')
    expect(renderText('imprint', locale, bare).querySelector('a[href^="tel:"]')).toBeNull()
  })

  it.each(locales)('link the phone number as tel: without its spaces in %s', async (locale) => {
    const root = renderText('imprint', locale)
    // The target is set once the page is mounted, so the first render matches the server text.
    await nextTick()
    const link = root.querySelector('a[href^="tel:"]')
    expect(link?.getAttribute('href')).toBe('tel:+49300000000')
    expect(link?.textContent).toBe(OPERATOR.phone)
  })

  it.each(locales)('show the optional imprint entries in %s when set', (locale) => {
    const full: Operator = {
      ...OPERATOR,
      representative: 'Example Representative',
      register: 'Example court, HRB 0',
      contentResponsible: 'Example Editor',
    }
    const text = textOf('imprint', locale, full)
    for (const fact of [full.representative, full.register, full.contentResponsible]) {
      expect(text).toContain(fact)
    }
  })

  it.each(locales)('show the data protection contact in the privacy statement in %s', (locale) => {
    const text = textOf('privacy', locale, { ...OPERATOR, dataProtection: 'privacy@example.com' })
    expect(text).toContain('privacy@example.com')
    expect(textOf('privacy', locale)).not.toContain('privacy@example.com')
  })
})

describe('the imprint', () => {
  it.each([
    ['de', ['Kontakt', 'Umsatzsteuer-ID', 'Redaktionell verantwortlich nach § 18 Abs. 2 MStV']],
    ['en', ['Contact', 'VAT ID', 'Editorially responsible under Section 18(2)']],
  ] as const)('has the sections of the imprint in %s', (locale, headings) => {
    const text = textOf('imprint', locale)
    for (const heading of headings) {
      expect(text).toContain(heading)
    }
  })

  it.each(locales)('names the operator facts in %s', (locale) => {
    const text = textOf('imprint', locale)
    for (const fact of [
      OPERATOR.name,
      OPERATOR.street,
      `${OPERATOR.postalCode} ${OPERATOR.city}`,
      OPERATOR.phone,
      OPERATOR.email,
      OPERATOR.vatId,
    ]) {
      expect(text).toContain(fact)
    }
  })

  it.each(locales)('has no dispute resolution section in %s', (locale) => {
    const text = textOf('imprint', locale).toLowerCase()
    for (const banned of [
      'streitbeilegung',
      'verbraucherschlichtung',
      'dispute resolution',
      'arbitration board',
      'ec.europa.eu',
    ]) {
      expect(text).not.toContain(banned)
    }
  })

  it('says which language is the binding one', () => {
    expect(textOf('imprint', 'en')).toContain('The German version is the legally binding one.')
    expect(textOf('imprint', 'de')).toContain('Rechtlich verbindlich ist die deutsche Fassung.')
  })
})

describe('the privacy statement', () => {
  it.each([
    [
      'de',
      [
        '1. Datenschutz auf einen Blick',
        '2. Hosting',
        '3. Allgemeine Hinweise und Pflichtinformationen',
        '4. Datenerfassung auf dieser Website',
        '5. Links zu anderen Websites',
        'Hinweis zur verantwortlichen Stelle',
        'Speicherdauer',
        'SSL- bzw. TLS-Verschlüsselung',
        'Cookies',
        'Lokaler Speicher (Farbdarstellung)',
        'Server-Log-Dateien',
        'Ratenbegrenzung',
        'Besucherstatistik mit Umami',
        'Anfrage per E-Mail oder Telefon',
        'Links zu anderen Anbietern',
      ],
    ],
    [
      'en',
      [
        '1. Data protection at a glance',
        '2. Hosting',
        '3. General information and mandatory information',
        '4. Data collection on this website',
        '5. Links to other websites',
        'Note on the controller',
        'Storage period',
        'SSL or TLS encryption',
        'Cookies',
        'Local storage (colour scheme)',
        'Server log files',
        'Rate limiting',
        'Visitor statistics with Umami',
        'Inquiry by email or phone',
        'Links to other providers',
      ],
    ],
  ] as const)('has the sections of the template policy in %s', (locale, headings) => {
    const text = textOf('privacy', locale)
    expect(headings.filter((heading) => !text.includes(heading))).toEqual([])
  })

  it('has the same structure in German and English', () => {
    const shape = (locale: Locale): Record<string, number> => {
      const root = renderText('privacy', locale)
      const out: Record<string, number> = {}
      // The links differ: the English text links to the German version.
      for (const tag of ['h2', 'h3', 'h4', 'p', 'ul', 'li']) {
        out[tag] = root.querySelectorAll(tag).length
      }
      return out
    }
    expect(shape('en')).toEqual(shape('de'))
  })

  it.each(locales)('names the controller and the storage names in %s', (locale) => {
    const text = textOf('privacy', locale)
    for (const fact of [
      OPERATOR.name,
      OPERATOR.email,
      OPERATOR.street,
      STORAGE.languageCookie,
      STORAGE.themeKey,
    ]) {
      expect(text).toContain(fact)
    }
  })

  // Each pin is a whole clause, so a changed figure or a flipped negation fails it. A bare
  // figure such as "30 Tagen" would still match the second place it appears in.
  it.each([
    [
      'de',
      [
        // retention and legal basis, the owner's promise about the hosting
        'und spätestens nach 30 Tagen automatisch gelöscht. Die einzige Ausnahme von diesen 30 Tagen:',
        'Die Statistikdaten werden nach 14 Monaten automatisch gelöscht. In den Sicherungskopien der Datenbank bleiben sie danach noch bis zu 15 Tage erhalten.',
        'Die Erfassung dieser Daten erfolgt auf Grundlage von Art. 6 Abs. 1 lit. f DSGVO.',
        'Die Website wird auf eigener Hardware in Deutschland betrieben.',
        // the cookie the server only reads
        'Diese Website setzt keine Cookies.',
        'liest unser Server es nur, um Sie beim Aufruf der Startadresse oder der Adressen des Impressums und der Datenschutzerklärung ohne Sprachangabe (/imprint und /privacy) in die Sprache dieses Cookies zu leiten.',
        'Diese Website setzt dieses Cookie nicht, und der Server verwendet es zu nichts anderem.',
        'Die Wahl wird nicht an unseren Server gesendet.',
        // the application log
        'IP-Adresse in voller Länge.',
        'Nicht erfasst werden im Zugriffsprotokoll der Anwendung der Browsertyp Ihres Geräts (User-Agent) und eine etwaige Referrer-URL.',
        'eine zufällige, von unserem Server vergebene Anfrage-Kennung',
        // the rate limit
        'Bei IPv6 zählt er je Netz, nach den ersten 64 Bit der Adresse.',
        'Dieser Zähler existiert ausschließlich im Arbeitsspeicher unseres Servers.',
        'Nicht gezählt werden Anfragen mit einer ungültig aufgebauten Adresse (zum Beispiel mit verschlüsseltem Schrägstrich, mit Prozentzeichen, mit umgekehrtem Schrägstrich, mit verschlüsselten Punkten oder mit einem Namen, der mit einem Punkt beginnt, etwa .hidden).',
        'Unser Server beantwortet sie sofort mit „nicht gefunden“; sie erscheinen nur im Zugriffsprotokoll.',
        // the server side counting
        'Umami läuft nicht in Ihrem Browser: Es wird kein Skript geladen, kein Cookie gesetzt',
        'aufgerufene Seite als Routenmuster der Website, nicht als angefragter Pfad und ohne angehängte Parameter (ohne Seitentitel)',
        'gekürzt auf das Netz /24 (IPv4) bzw. /48 (IPv6); die vollständige IP-Adresse erhält Umami nicht',
        'auch wenn Ihr Browser eine zwischengespeicherte Seite nur neu prüfen lässt und unser Server mit „nicht geändert“ antwortet.',
        'Weiterleitungen, Fehlerseiten und Dateien wie Skripte, Bilder und die Sitemap werden nicht gezählt.',
        'Nicht erfasst werden außerdem Aufrufe, bei denen Ihr Browser das Signal „Do Not Track“ (DNT) oder „Global Privacy Control“ (GPC) sendet,',
        'Aufrufe, die Ihr Browser nur vorab lädt,',
        'Aufrufe, die Ihr Browser als etwas anderes als einen Seitenaufruf kennzeichnet (zum Beispiel Abrufe durch ein Skript oder in einem eingebetteten Rahmen),',
        'Aufrufe durch Bots und Anfragen aus privaten Adressbereichen.',
        // no third party, nothing stored for the language, nothing else on the device
        'Ihr Browser lädt keine Dienste von Drittanbietern und alle Inhalte ausschließlich von unserem eigenen Server.',
        'Auch der Wechsel der Sprache über den Link in der Kopfzeile speichert nichts: Die Sprache ergibt sich aus der Adresse der Seite.',
        'Es dient keiner Wiedererkennung und keiner Statistik.',
        'Darüber hinaus speichern wir keine weiteren Informationen in Ihrem Endgerät, greifen nicht auf dort gespeicherte Informationen zu und setzen auch kein Device-Fingerprinting im Browser ein.',
        // the application log: on calls, not on every call
        'Bei Aufrufen dieser Website schreibt unsere Anwendung (unser Webserver) automatisch eine Protokollzeile, das Zugriffsprotokoll der Anwendung.',
        'Bearbeitungsdauer der Anfrage',
        // the rate limit counter and what it applies to
        'Er wird nicht auf Festplatte geschrieben und nicht an Dritte übermittelt.',
        'verwirft unser Server den zugehörigen Zähler automatisch; eine darüberhinausgehende Aufbewahrung findet nicht statt.',
        'Diese Ratenbegrenzung gilt für Anfragen an diese Website: für Seitenaufrufe, für die zugehörigen Design- und Bilddateien, für die Dateien, die Suchmaschinen auslesen, und für Anfragen an Adressen, die es auf dieser Website nicht gibt.',
        // what Umami receives and when it counts
        'Herkunft der Referrer URL (Protokoll, Domain und gegebenenfalls Port, ohne Pfad und Parameter), sofern Sie von einer anderen Website kommen und Ihr Browser sie übermittelt',
        'bevorzugte Sprache Ihres Browsers',
        'der Hostname dieser Website und die Kennung der Website bei Umami',
        'Gezählt wird, nachdem eine HTML-Seite erfolgreich ausgeliefert wurde,',
        // recipients and revocation, as far as this site goes
        'Wir geben personenbezogene Daten nicht an externe Stellen weiter, es sei denn, wir sind gesetzlich dazu verpflichtet (z. B. gegenüber Behörden).',
        'Die Seitenaufrufe zählt unser Server mit unserem eigenen Umami (siehe „Besucherstatistik mit Umami“); auch dort findet keine Weitergabe an Dritte statt. Darüber hinaus geben wir keine Daten weiter.',
        'Diese Website verarbeitet Daten nicht auf Grundlage einer Einwilligung.',
      ],
    ],
    [
      'en',
      [
        'deleted automatically after 30 days at the latest. The only exception to these 30 days:',
        'The statistics data is deleted automatically after 14 months. It then remains in the database backups for up to 15 more days.',
        'This data is collected on the basis of Art. 6(1)(f) GDPR.',
        'The website runs on our own hardware in Germany.',
        'This website sets no cookies.',
        'reads it only to send you to the page in that language when you call the start address or the addresses of the imprint and the privacy statement without a language (/imprint and /privacy).',
        'This website does not set this cookie, and the server uses it for nothing else.',
        'The choice is not sent to our server.',
        'IP address in full.',
        "The application's access log does not record the browser type of your device (user agent) or any referrer URL.",
        'a random request ID assigned by our server',
        'For IPv6, it counts per network, by the first 64 bits of the address.',
        'This counter exists only in the working memory of our server.',
        'Requests with an invalidly formed address are not counted (for example with an encoded slash, with a percent sign, with a backslash, with encoded dots or with a name that starts with a dot, such as .hidden).',
        'Our server answers them immediately with "not found"; they appear only in the access log.',
        'Umami does not run in your browser: no script is loaded, no cookie is set',
        'the page called, as the route pattern of the website, not as the requested path and without attached parameters (without a page title)',
        'shortened to the /24 network (IPv4) or /48 network (IPv6); Umami does not receive the complete IP address',
        'also when your browser only has a cached page revalidated and our server answers "not modified".',
        'Redirects, error pages and files such as scripts, images and the sitemap are not counted.',
        'Also not recorded are calls where your browser sends the "Do Not Track" (DNT) or "Global Privacy Control" (GPC) signal,',
        'calls that your browser only preloads,',
        'calls that your browser marks as something other than a page view (for example fetches by a script or in an embedded frame),',
        'calls by bots and requests from private address ranges.',
        'Your browser loads no third-party services and all content comes from our own server only.',
        'Switching the language with the link in the header stores nothing either: the language follows from the address of the page.',
        'It serves no recognition and no statistics.',
        'Beyond this, we store no further information in your end device, access no information stored there and use no device fingerprinting in the browser.',
        "On calls of this website, our application (our web server) automatically writes a log line, the application's access log.",
        'processing time of the request',
        'It is not written to disk and not passed to third parties.',
        'our server discards the counter automatically; no retention beyond that takes place.',
        'This rate limiting applies to requests to this website: to page views, to the associated style and image files, to the files that search engines read, and to requests to addresses that do not exist on this website.',
        'origin of the referrer URL (protocol, domain and where applicable port, without path and parameters), if you come from another website and your browser sends it',
        'preferred language of your browser',
        'the host name of this website and the ID of the website in Umami',
        'A view is counted after an HTML page was delivered successfully,',
        'We do not pass personal data on to external parties unless we are legally obliged to do so (for example towards authorities).',
        'Our server counts page views with our own Umami (see "Visitor statistics with Umami"); no data is passed to third parties there either. We pass on no data beyond that.',
        'This website does not process data on the basis of consent.',
      ],
    ],
  ] as const)('pins the claims about what the site collects and keeps in %s', (locale, clauses) => {
    const text = textOf('privacy', locale)
    expect(clauses.filter((clause) => !text.includes(clause))).toEqual([])
  })

  it.each([
    [
      'de',
      ['leerem Pfadteil', 'gilt ein Jahr', 'Der Sprachwechsel setzt', 'Bei jedem Aufruf dieser'],
    ],
    ['en', ['empty path segment', 'lasts one year', 'The language switch sets', 'On every call']],
  ] as const)('does not repeat the claims the server contradicts in %s', (locale, phrases) => {
    // The server answers a path with an empty segment 404 before it counts, and this site sets
    // no language cookie.
    const text = textOf('privacy', locale)
    expect(phrases.filter((phrase) => text.includes(phrase))).toEqual([])
  })

  it.each(locales)('names the one service the page links to in %s', (locale) => {
    expect(textOf('privacy', locale)).toContain('GitHub')
  })

  it.each([
    [
      'de',
      [
        'WhatsApp',
        'Instagram',
        'Facebook',
        'Meta',
        'LinkedIn',
        'Kontaktdatei',
        'Kontaktformular',
        'Proof of Work',
        'Telefax',
        'Allgemeine Geschäftsbedingungen',
        // template wording about business, customers and processing agreements
        'Geschäftstätigkeit',
        'unserer Kunden',
        'gemeinsamen Verarbeitung',
        'Vertrag über Auftragsverarbeitung',
        'Viele Datenverarbeitungsvorgänge',
        'nur mit Ihrer ausdrücklichen Einwilligung',
      ],
    ],
    [
      'en',
      [
        'WhatsApp',
        'Instagram',
        'Facebook',
        'Meta',
        'LinkedIn',
        'contact file',
        'contact form',
        'proof of work',
        'fax',
        'Terms and Conditions',
        'business activities',
        'of our customers',
        'joint processing',
        'data processing agreement',
        'Many data processing operations',
        'only possible with your explicit consent',
      ],
    ],
  ] as const)('drops what this site has no basis for in %s', (locale, dropped) => {
    const text = textOf('privacy', locale)
    expect(dropped.filter((phrase) => text.includes(phrase))).toEqual([])
  })

  it.each(locales)('has no dispute resolution section in %s', (locale) => {
    const text = textOf('privacy', locale).toLowerCase()
    expect(text).not.toContain('streitbeilegung')
    expect(text).not.toContain('dispute resolution')
  })

  it.each(locales)('carries no owner decision marker in %s', (locale) => {
    for (const page of ['imprint', 'privacy'] as const) {
      const root = renderText(page, locale)
      expect(root.querySelector('[data-owner-decision]')).toBeNull()
      expect(root.textContent).not.toContain('OWNER DECISION')
    }
  })
})
