// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

import { operatorPlaceholders, type Operator } from '#ui/operator'

// Only static-server replaces the placeholders. Nuxt dev has no operator.
export const operator: Operator = import.meta.dev
  ? { name: '', street: '', postalCode: '', city: '', email: '' }
  : operatorPlaceholders
