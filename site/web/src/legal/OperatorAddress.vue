<script setup lang="ts">
import type { Operator } from '../lib/operator'

// The postal address of the operator, the one block the imprint and the privacy statement share.
// name replaces the operator's own name, for the person the editorial responsibility names.
defineProps<{ operator: Operator; name?: string }>()
</script>

<template>
  <p>
    {{ name ?? operator.name }}<br />
    {{ operator.street }}<br />
    {{ operator.postalCode }} {{ operator.city
    }}<template v-if="operator.country">, {{ operator.country }}</template>
  </p>
</template>
