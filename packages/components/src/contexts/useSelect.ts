'use client'
import { createContext, useContext } from 'react'

type SelectType = 'default' | 'radio' | 'checkbox'
type SelectValue<T extends SelectType> = T extends 'radio' ? string : string[]

interface SelectContextValue {
  open: boolean
  setOpen: (open: boolean) => void
  value: SelectValue<SelectType>
  setValue: (value: string) => void
  type: SelectType
  listboxId: string
  triggerId: string
  setTriggerId: (id: string) => void
  ref: React.RefObject<HTMLDivElement | null>
  /** The select whose list has an option that opens the list of this one */
  parent?: SelectContextValue
  /** Whether the text has a typography of its own */
  hasTypography?: boolean
}

export const SelectContext = createContext<SelectContextValue | null>(null)

export const useSelect = () => {
  const context = useContext(SelectContext)
  if (!context) {
    throw new Error('useSelect must be used within a Select')
  }
  return context
}
