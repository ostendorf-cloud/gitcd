<script setup lang="ts">
import { onMounted, ref } from 'vue'

import { phoneHref, type Operator } from '../lib/operator'
import OperatorLine from './OperatorLine'

// The contact lines of the operator: the phone number where one is set, always the email, and
// the data protection contact where the page asks for it and one is set. The labels come from
// the text, since the two languages say them differently.
defineProps<{
  operator: Operator
  phoneLabel: string
  emailLabel: string
  dataProtectionLabel?: string
}>()

// The server writes the phone number as it is set, and the link target drops its spaces. The
// target would not match the server's text on hydration, so it is added once the page is mounted.
const mounted = ref(false)
onMounted(() => {
  mounted.value = true
})
</script>

<template>
  <p>
    <OperatorLine as="span" :operator="operator" field="phone"
      >{{ phoneLabel }}:
      <a
        class="text-accent-text hover:underline"
        :href="mounted && operator.phone ? phoneHref(operator.phone) : undefined"
        >{{ operator.phone }}</a><br
    /></OperatorLine>
    {{ emailLabel }}:
    <a class="text-accent-text hover:underline" :href="`mailto:${operator.email}`">{{
      operator.email
    }}</a>
    <OperatorLine v-if="dataProtectionLabel" as="span" :operator="operator" field="dataProtection"
      ><br />{{ dataProtectionLabel }}: {{ operator.dataProtection }}</OperatorLine
    >
  </p>
</template>
