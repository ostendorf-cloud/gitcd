<script setup lang="ts">
import type { Operator } from '../lib/operator'
import OperatorAddress from './OperatorAddress.vue'
import OperatorContact from './OperatorContact.vue'
import OperatorLine from './OperatorLine'

// The operator is null when the page does not know it: the build holds none, the server fills it
// into the text at start, and the browser reads it from the page head.
defineProps<{ operator: Operator | null }>()
</script>

<template>
  <div class="flex flex-col gap-6 text-text">
    <p class="text-text-muted">Rechtlich verbindlich ist die deutsche Fassung.</p>

    <section v-if="operator" class="flex flex-col gap-3">
      <OperatorAddress :operator="operator" />
      <OperatorLine :operator="operator" field="representative">
        <p>Vertreten durch: {{ operator.representative }}</p>
      </OperatorLine>
      <OperatorLine :operator="operator" field="register">
        <p>Registereintrag: {{ operator.register }}</p>
      </OperatorLine>
    </section>

    <section v-if="operator" class="flex flex-col gap-3">
      <h2 class="text-xl font-semibold text-text">Kontakt</h2>
      <OperatorContact :operator="operator" phone-label="Telefon" email-label="E-Mail" />
    </section>

    <OperatorLine v-if="operator" :operator="operator" field="vatId">
      <section class="flex flex-col gap-3">
        <h2 class="text-xl font-semibold text-text">Umsatzsteuer-ID</h2>
        <p>
          Umsatzsteuer-Identifikationsnummer gemäß §27a Umsatzsteuergesetz: {{ operator.vatId }}
        </p>
      </section>
    </OperatorLine>

    <section v-if="operator" class="flex flex-col gap-3">
      <h2 class="text-xl font-semibold text-text">
        Redaktionell verantwortlich nach § 18 Abs. 2 MStV
      </h2>
      <OperatorAddress :operator="operator" :name="operator.contentResponsible" />
    </section>

    <p v-else role="status" class="text-text-muted">
      Die Angaben zum Betreiber werden beim Laden der Seite eingefügt. Dafür ist JavaScript nötig.
    </p>
  </div>
</template>
