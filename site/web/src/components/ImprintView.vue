<script setup lang="ts">
import { GovueFooter, GovueLegalPage } from '@ostendorf-cloud/govue'

import { copy } from '../lib/copy'
import { useLocale } from '../lib/language'
import OwnerDecision from './OwnerDecision.vue'

// The imprint of this site. The text is the site's own and a draft until the
// owner has supplied the facts marked below and reviewed it. It names no
// dispute resolution body: the site sells nothing.
const locale = useLocale()
</script>

<template>
  <GovueLegalPage page="imprint" :title="copy[locale].imprintTitle">
    <div v-if="locale === 'de'" class="flex flex-col gap-4 text-base text-text">
      <OwnerDecision>
        <p>
          Dieser Text ist ein Entwurf. Der Betreiber ergänzt die markierten Angaben und prüft den
          Text, bevor die Seite live geht.
        </p>
      </OwnerDecision>

      <h2 class="text-xl font-semibold">Angaben zum Anbieter</h2>
      <p>
        gitcd.ostendorf.cloud ist die Website des Open-Source-Werkzeugs gitcd. Anbieter dieser
        Website ist Simon Ostendorf.
      </p>
      <OwnerDecision>
        <p>
          Die ladungsfähige Anschrift des Anbieters (Straße, Hausnummer, Postleitzahl, Ort). Sie
          fehlt hier absichtlich und wird nicht erraten.
        </p>
      </OwnerDecision>

      <h2 class="text-xl font-semibold">Kontakt</h2>
      <OwnerDecision>
        <p>
          Eine E-Mail-Adresse, unter der der Anbieter schnell erreichbar ist, und falls gewünscht
          eine zweite Möglichkeit der Kontaktaufnahme.
        </p>
      </OwnerDecision>

      <h2 class="text-xl font-semibold">Inhalt dieser Website</h2>
      <p>
        Die Dokumentation auf dieser Website stammt aus dem Quellcode-Repository von gitcd. Der
        Quellcode steht unter der Apache-Lizenz 2.0. Die Website verkauft nichts und enthält keine
        Werbung.
      </p>
    </div>

    <div v-else class="flex flex-col gap-4 text-base text-text">
      <OwnerDecision>
        <p>
          This text is a draft. The owner adds the marked facts and reviews the text before the page
          goes live.
        </p>
      </OwnerDecision>

      <h2 class="text-xl font-semibold">Provider</h2>
      <p>
        gitcd.ostendorf.cloud is the website of the open source tool gitcd. The provider of this
        website is Simon Ostendorf.
      </p>
      <OwnerDecision>
        <p>
          The postal address at which the provider can be served (street, number, postcode, town).
          It is left out on purpose and is not guessed.
        </p>
      </OwnerDecision>

      <h2 class="text-xl font-semibold">Contact</h2>
      <OwnerDecision>
        <p>
          An email address at which the provider can be reached quickly, and a second way to get in
          touch if wanted.
        </p>
      </OwnerDecision>

      <h2 class="text-xl font-semibold">Content of this website</h2>
      <p>
        The documentation on this website comes from the gitcd source repository. The source code is
        licensed under the Apache License 2.0. The website sells nothing and carries no advertising.
      </p>
    </div>
  </GovueLegalPage>
  <GovueFooter :legal="['imprint', 'privacy']" :note="copy[locale].note" />
</template>
