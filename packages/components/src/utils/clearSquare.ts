import { css } from '@devup-ui/react'

/** Behind the X of 16px that clears a field: a square of 24px, seen while it is under the mouse or pressed */
export const clearSquare = css({
  _active: {
    _after: { bg: 'var(--containerPush, light-dark(#E6E6E9, #595963))' },
    color: 'var(--text, light-dark(#43434C, #E6E6E9))',
  },
  _after: {
    borderRadius: '4px',
    content: '""',
    inset: '-4px',
    pos: 'absolute',
    transition: 'background-color 0.15s',
    zIndex: -1,
  },
  // A touch leaves hover behind
  _media: {
    '(hover: hover)': {
      selectors: {
        '&:hover:not(:active)': {
          color: 'var(--text, light-dark(#43434C, #E6E6E9))',
        },
        '&:hover:not(:active)::after': {
          bg: 'var(--containerHover, light-dark(#F4F4F6, #43434C))',
        },
      },
    },
  },
  _motionReduce: {
    _after: { transition: 'none' },
    transition: 'none',
  },
  isolation: 'isolate',
  styleOrder: 2,
  transition: 'color 0.15s',
})
