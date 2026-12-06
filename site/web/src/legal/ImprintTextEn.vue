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
    <p class="text-text-muted">
      This English text is a convenience translation. The German version is the legally binding one.
      <a class="text-accent-text hover:underline" href="/de/imprint" lang="de" hreflang="de"
        >View the German version</a
      >
    </p>

    <section v-if="operator" class="flex flex-col gap-3">
      <OperatorAddress :operator="operator" />
      <OperatorLine :operator="operator" field="representative">
        <p>Represented by: {{ operator.representative }}</p>
      </OperatorLine>
      <OperatorLine :operator="operator" field="register">
        <p>Register entry: {{ operator.register }}</p>
      </OperatorLine>
    </section>

    <section v-if="operator" class="flex flex-col gap-3">
      <h2 class="text-xl font-semibold text-text">Contact</h2>
      <OperatorContact :operator="operator" phone-label="Phone" email-label="Email" />
    </section>

    <OperatorLine v-if="operator" :operator="operator" field="vatId">
      <section class="flex flex-col gap-3">
        <h2 class="text-xl font-semibold text-text">VAT ID</h2>
        <p>VAT identification number per Section 27a of the German VAT Act: {{ operator.vatId }}</p>
      </section>
    </OperatorLine>

    <section v-if="operator" class="flex flex-col gap-3">
      <h2 class="text-xl font-semibold text-text">
        Editorially responsible under Section 18(2) of the German Interstate Media Treaty (MStV)
      </h2>
      <OperatorAddress :operator="operator" :name="operator.contentResponsible" />
    </section>

    <p v-else role="status" class="text-text-muted">
      The operator details are added when the page loads. This needs JavaScript.
    </p>
  </div>
</template>
