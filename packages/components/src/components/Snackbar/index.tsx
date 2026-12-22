'use client'

import { forwardRef } from 'react'

import { SnackbarCard, type SnackbarProps } from './SnackbarCard'

export type { SnackbarProps } from './SnackbarCard'
export {
  SnackbarProvider,
  type SnackbarProviderProps,
} from './SnackbarProvider'

/** The look of a snackbar: an icon for its type, a message and at most one button. `useSnackbar` shows it at the edge of the screen */
export const Snackbar = forwardRef<HTMLDivElement, SnackbarProps>(
  function Snackbar(props, ref) {
    return <SnackbarCard ref={ref} {...props} />
  },
)
