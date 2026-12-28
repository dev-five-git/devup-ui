import { css } from '@devup-ui/react'

/** The line around a part of the panel that is typed in or chosen from */
export const frame = css({
  _focusWithin: {
    borderColor:
      'var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))',
    boxShadow:
      '0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
  },
  // A touch leaves hover behind
  _media: {
    '(hover: hover)': {
      selectors: {
        '&:hover:not(:focus-within)': {
          borderColor: 'var(--borderBold, light-dark(#93939B, #75757F))',
        },
      },
    },
  },
  border: '1px solid var(--border, light-dark(#D4D4D9, #595963))',
  borderRadius: '8px',
  boxSizing: 'border-box',
  h: '32px',
  styleOrder: 1,
})
