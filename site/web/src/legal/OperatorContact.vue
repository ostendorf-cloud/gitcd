<script setup lang="ts">
import { phoneHref, type Operator } from '../lib/operator'

// The contact lines of the operator: the phone number where one is set, always the email, and
// the data protection contact where the page asks for it and one is set. The labels come from
// the text, since the two languages say them differently.
defineProps<{
  operator: Operator
  phoneLabel: string
  emailLabel: string
  dataProtectionLabel?: string
}>()
</script>

<template>
  <p>
    <template v-if="operator.phone">
      {{ phoneLabel }}:
      <a class="text-accent-text hover:underline" :href="phoneHref(operator.phone)">{{
        operator.phone
      }}</a><br />
    </template>
    {{ emailLabel }}:
    <a class="text-accent-text hover:underline" :href="`mailto:${operator.email}`">{{
      operator.email
    }}</a>
    <template v-if="dataProtectionLabel && operator.dataProtection"
      ><br />{{ dataProtectionLabel }}: {{ operator.dataProtection }}</template
    >
  </p>
</template>
