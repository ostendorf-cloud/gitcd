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
    <p class="text-text-muted">
      This English text is a convenience translation. The German version is the legally binding one.
      <a class="text-accent-text hover:underline" href="/de/imprint" lang="de" hreflang="de"
        >View the German version</a
      >
    </p>

    <section v-if="operator" class="flex flex-col gap-3">
      <OperatorAddress :operator="operator" />
      <p v-if="operator.representative">Represented by: {{ operator.representative }}</p>
      <p v-if="operator.register">Register entry: {{ operator.register }}</p>
    </section>

    <section v-if="operator" class="flex flex-col gap-3">
      <h2 class="text-xl font-semibold text-text">Contact</h2>
      <OperatorContact :operator="operator" phone-label="Phone" email-label="Email" />
    </section>

    <section v-if="operator?.vatId" class="flex flex-col gap-3">
      <h2 class="text-xl font-semibold text-text">VAT ID</h2>
      <p>VAT identification number per Section 27a of the German VAT Act: {{ operator.vatId }}</p>
    </section>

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
