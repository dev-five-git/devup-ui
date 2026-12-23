import { css } from '@devup-ui/react'

/**
 * The class name of fields with text smaller than 16px. iPhones and iPads zoom in on such a field
 * as it gets focus, and only there is it larger. Not for a field with a `typography` that is given.
 */
export const iosText = css({
  styleOrder: 3,
  _supports: { '(-webkit-touch-callout: none)': { fontSize: '16px' } },
})
