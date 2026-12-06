import { createTextVNode, defineComponent, h, type PropType } from 'vue'

import { isTokenOperator, lineTokens, type Operator, type OperatorLineField } from '../lib/operator'

/**
 * OperatorLine wraps the part of a page that exists only while one optional operator field is
 * set. The wrapper element always renders and has no box of its own, so it stays in place whether
 * the line is there or not. The prerender writes the line between the begin and the end token of
 * the field, and the server removes the line, tokens included, when the field is empty. The
 * browser renders the line when the field is set, so it finds the markup the server left.
 */
export default defineComponent({
  name: 'OperatorLine',
  props: {
    operator: { type: Object as PropType<Operator>, required: true },
    field: { type: String as PropType<OperatorLineField>, required: true },
    as: { type: String as PropType<'div' | 'span'>, default: 'div' },
  },
  setup(props, { slots }) {
    return () => {
      const content = slots.default?.() ?? []
      if (isTokenOperator(props.operator)) {
        const { begin, end } = lineTokens(props.field)
        return h(props.as, { class: 'contents' }, [
          createTextVNode(begin),
          ...content,
          createTextVNode(end),
        ])
      }
      return h(props.as, { class: 'contents' }, props.operator[props.field] ? content : [])
    }
  },
})
