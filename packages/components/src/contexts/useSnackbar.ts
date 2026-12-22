'use client'
import { createContext, type ReactNode, useContext } from 'react'

export type SnackbarType = 'success' | 'error' | 'warning'

export interface SnackbarAction {
  label: ReactNode
  onClick: () => void
}

export interface SnackbarOptions {
  message: ReactNode
  /** `error` is read out at once, the others when the screen reader is done */
  type?: SnackbarType
  /** A button after the message, which also closes the snackbar */
  action?: SnackbarAction
  /** Milliseconds it stays; `null` keeps it until it is closed */
  duration?: number | null
}

export interface SnackbarContextValue {
  /** Shows a snackbar and gives the id to close it with */
  show: (options: SnackbarOptions) => string
  close: (id: string) => void
}

export const SnackbarContext = createContext<SnackbarContextValue | null>(null)

export const useSnackbar = (): SnackbarContextValue => {
  const context = useContext(SnackbarContext)
  if (!context) {
    throw new Error('useSnackbar must be used within a SnackbarProvider')
  }
  return context
}
