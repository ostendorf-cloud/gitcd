<script setup lang="ts">
import type { Operator } from '../lib/operator'
import OperatorAddress from './OperatorAddress.vue'
import OperatorContact from './OperatorContact.vue'

// The operator is null until the page knows it: the build holds none, the page reads it from its
// own head once it is mounted.
defineProps<{ operator: Operator | null }>()
</script>

<template>
  <div class="flex flex-col gap-6 text-text">
    <p class="text-text-muted">Rechtlich verbindlich ist die deutsche Fassung.</p>

    <section v-if="operator" class="flex flex-col gap-3">
      <OperatorAddress :operator="operator" />
      <p v-if="operator.representative">Vertreten durch: {{ operator.representative }}</p>
      <p v-if="operator.register">Registereintrag: {{ operator.register }}</p>
    </section>

    <section v-if="operator" class="flex flex-col gap-3">
      <h2 class="text-xl font-semibold text-text">Kontakt</h2>
      <OperatorContact :operator="operator" phone-label="Telefon" email-label="E-Mail" />
    </section>

    <section v-if="operator?.vatId" class="flex flex-col gap-3">
      <h2 class="text-xl font-semibold text-text">Umsatzsteuer-ID</h2>
      <p>Umsatzsteuer-Identifikationsnummer gemäß §27a Umsatzsteuergesetz: {{ operator.vatId }}</p>
    </section>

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
