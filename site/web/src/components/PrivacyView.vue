<script setup lang="ts">
import { GovueFooter, GovueLegalPage } from '@ostendorf-cloud/govue'

import { copy } from '../lib/copy'
import { useLocale } from '../lib/language'
import OwnerDecision from './OwnerDecision.vue'

// The privacy statement of this site, written from what the site does: no
// cookie, no script of a third party, a server side page view count that
// sends a masked address to the owner's Umami, and the server's access log.
// The text is a draft until the owner has supplied the facts marked below
// and reviewed it.
const locale = useLocale()
</script>

<template>
  <GovueLegalPage page="privacy" :title="copy[locale].privacyTitle">
    <div v-if="locale === 'de'" class="flex flex-col gap-4 text-base text-text">
      <OwnerDecision>
        <p>
          Dieser Text ist ein Entwurf. Der Betreiber ergänzt die markierten Angaben und prüft den
          Text, bevor die Seite live geht.
        </p>
      </OwnerDecision>

      <h2 class="text-xl font-semibold">Verantwortlicher</h2>
      <p>Verantwortlich für die Datenverarbeitung auf dieser Website ist Simon Ostendorf.</p>
      <OwnerDecision>
        <p>Anschrift und E-Mail-Adresse des Verantwortlichen, wie im Impressum.</p>
      </OwnerDecision>

      <h2 class="text-xl font-semibold">Kurz gefasst</h2>
      <ul class="list-disc pl-6">
        <li>Die Website setzt keine Cookies.</li>
        <li>
          Sie lädt nichts von Servern Dritter nach: keine Schriften, keine Skripte, keine Bilder.
        </li>
        <li>Sie enthält keine Werbung und kein Tracking durch Dritte.</li>
        <li>Seitenaufrufe zählt der Server selbst, ohne Skript in Ihrem Browser.</li>
      </ul>

      <h2 class="text-xl font-semibold">Server-Logdaten</h2>
      <p>
        Bei jedem Aufruf schreibt der Server eine Logzeile. Sie enthält die Methode, die aufgerufene
        Seite als Routenmuster, den Statuscode, die Größe der Antwort, die Dauer und die IP-Adresse,
        von der die Anfrage kommt. Das dient dem sicheren und stabilen Betrieb. Die Rechtsgrundlage
        ist Art. 6 Abs. 1 Buchst. f DSGVO.
      </p>
      <OwnerDecision>
        <p>
          Wie lange die Logzeilen aufbewahrt werden, und bei welchem Anbieter und in welchem Land
          die Website gehostet wird. Beides hängt vom Betrieb ab und steht hier nicht fest.
        </p>
      </OwnerDecision>

      <h2 class="text-xl font-semibold">Besucherstatistik</h2>
      <p>
        Der Server meldet jeden Seitenaufruf an eine Umami-Instanz. Es läuft kein Skript in Ihrem
        Browser und es wird kein Cookie gesetzt. Vor der Meldung kürzt der Server die IP-Adresse auf
        ihr /24-Netz bei IPv4 und auf ihr /48-Netz bei IPv6. Wer das Signal „Do Not Track“ oder
        „Global Privacy Control“ sendet, wird nicht gezählt. Die Rechtsgrundlage ist Art. 6 Abs. 1
        Buchst. f DSGVO. Unser Interesse ist zu wissen, welche Teile der Dokumentation gelesen
        werden.
      </p>
      <OwnerDecision>
        <p>
          Wer die Umami-Instanz betreibt, wo sie läuft und wie lange sie Daten speichert. Ebenso, ob
          die Zählung für diese Website eingeschaltet wird. Ohne Umami-Adresse und Website-ID zählt
          der Server nichts, dann entfällt dieser Abschnitt.
        </p>
      </OwnerDecision>

      <h2 class="text-xl font-semibold">Lokaler Speicher</h2>
      <p>
        Wenn Sie die Farbdarstellung umstellen, speichert Ihr Browser diese Wahl im lokalen Speicher
        Ihres Geräts. Der Server erhält sie nicht. Die Sprache ergibt sich aus der Adresse der Seite
        und wird nicht gespeichert.
      </p>

      <h2 class="text-xl font-semibold">Links zu anderen Websites</h2>
      <p>
        Die Seiten verlinken auf GitHub. Beim Klick verlassen Sie diese Website. Ab dann gilt die
        Datenschutzerklärung von GitHub.
      </p>

      <h2 class="text-xl font-semibold">Ihre Rechte</h2>
      <p>
        Sie haben das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und
        Datenübertragbarkeit. Sie können der Verarbeitung nach Art. 21 DSGVO widersprechen, soweit
        sie auf einem berechtigten Interesse beruht. Sie können sich bei einer
        Datenschutz-Aufsichtsbehörde beschweren.
      </p>
      <OwnerDecision>
        <p>Die zuständige Aufsichtsbehörde, falls sie genannt werden soll.</p>
      </OwnerDecision>
    </div>

    <div v-else class="flex flex-col gap-4 text-base text-text">
      <OwnerDecision>
        <p>
          This text is a draft. The owner adds the marked facts and reviews the text before the page
          goes live.
        </p>
      </OwnerDecision>

      <h2 class="text-xl font-semibold">Controller</h2>
      <p>The controller for the data processing on this website is Simon Ostendorf.</p>
      <OwnerDecision>
        <p>The postal address and the email address of the controller, as in the imprint.</p>
      </OwnerDecision>

      <h2 class="text-xl font-semibold">In short</h2>
      <ul class="list-disc pl-6">
        <li>The website sets no cookies.</li>
        <li>It loads nothing from third party servers: no fonts, no scripts, no images.</li>
        <li>It has no advertising and no third party tracking.</li>
        <li>The server counts page views itself, without a script in your browser.</li>
      </ul>

      <h2 class="text-xl font-semibold">Server logs</h2>
      <p>
        The server writes one log line for every request. It holds the method, the page as a route
        pattern, the status code, the size of the answer, the duration and the IP address the
        request comes from. This serves a safe and stable operation. The legal basis is Art. 6(1)(f)
        GDPR.
      </p>
      <OwnerDecision>
        <p>
          How long the log lines are kept, and which provider hosts the website in which country.
          Both depend on the deployment and are not fixed here.
        </p>
      </OwnerDecision>

      <h2 class="text-xl font-semibold">Visitor statistics</h2>
      <p>
        The server reports each page view to a Umami instance. No script runs in your browser and no
        cookie is set. Before it reports, the server shortens the IP address to its /24 network for
        IPv4 and its /48 network for IPv6. A visitor who sends the Do Not Track or Global Privacy
        Control signal is not counted. The legal basis is Art. 6(1)(f) GDPR. Our interest is to
        learn which parts of the documentation are read.
      </p>
      <OwnerDecision>
        <p>
          Who runs the Umami instance, where it runs and how long it keeps data. Also whether the
          count is switched on for this website. Without a Umami address and website id the server
          counts nothing, and this section goes away.
        </p>
      </OwnerDecision>

      <h2 class="text-xl font-semibold">Local storage</h2>
      <p>
        When you change the colour scheme, your browser keeps that choice in the local storage of
        your device. The server does not receive it. The language follows the address of the page
        and is not stored.
      </p>

      <h2 class="text-xl font-semibold">Links to other websites</h2>
      <p>
        The pages link to GitHub. A click leaves this website. From then on the privacy statement of
        GitHub applies.
      </p>

      <h2 class="text-xl font-semibold">Your rights</h2>
      <p>
        You have the right of access, rectification, erasure, restriction of processing and data
        portability. You may object under Art. 21 GDPR where the processing rests on a legitimate
        interest. You may complain to a data protection supervisory authority.
      </p>
      <OwnerDecision>
        <p>The competent supervisory authority, if it is to be named.</p>
      </OwnerDecision>
    </div>
  </GovueLegalPage>
  <GovueFooter :legal="['imprint', 'privacy']" :note="copy[locale].note" />
</template>
