import { type KeyboardEvent, useRef, useState } from 'react'

export interface DropdownOption {
  value: string
  /** What it says; its value when left out */
  label?: string
  disabled?: boolean
}

/** Milliseconds between two letters of one word */
const TYPING = 500
/** Options a page up or down moves by */
const PAGE = 10

export const labelOf = ({ label, value }: DropdownOption) => label ?? value

/**
 * Moves through options by keys while focus stays on the field they belong to, the way a native
 * select does: the option moved to is chosen by Enter, Space or Tab, and left by Escape.
 */
export function useListbox(
  options: DropdownOption[],
  value: string,
  onChoose: (value: string) => void,
) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const typedRef = useRef({ text: '', at: 0 })
  const last = options.length - 1

  /** The closest option to `from` that can be chosen, first looking the way of `step`; -1 for none */
  const near = (from: number, step: 1 | -1) => {
    const start = Math.min(Math.max(from, 0), last)
    for (const way of [step, -step]) {
      for (let index = start; options[index]; index += way) {
        if (!options[index].disabled) return index
      }
    }
    return -1
  }

  const show = (at?: number) => {
    const chosen = options.findIndex((option) => option.value === value)
    setOpen(true)
    setActive(at ?? near(chosen, 1))
  }
  const close = () => setOpen(false)
  const choose = (index: number) => {
    const option = options[index]
    if (option?.disabled) return
    // It is what stays marked while the list goes
    setActive(index)
    close()
    if (option && option.value !== value) onChoose(option.value)
  }

  /** The option that starts with what is typed; the same letter again goes on to the next one */
  const type = (letter: string) => {
    const now = Date.now()
    const typed = typedRef.current
    const text = now - typed.at < TYPING ? typed.text + letter : letter
    typedRef.current = { text, at: now }

    const same = [...text].every((each) => each === text[0])
    const query = (same ? letter : text).toLowerCase()
    const from = open ? active : options.findIndex((o) => o.value === value)
    const found = options
      .map((_, index) => (from + index + (same ? 1 : 0)) % options.length)
      .find(
        (index) =>
          options[index] &&
          !options[index].disabled &&
          labelOf(options[index]).toLowerCase().startsWith(query),
      )
    show(found ?? (open ? active : undefined))
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const { key, altKey, ctrlKey, metaKey } = event
    if (ctrlKey || metaKey || event.nativeEvent.isComposing) return
    const typing =
      !!typedRef.current.text && Date.now() - typedRef.current.at < TYPING

    // Tab goes on to the next field with the option chosen
    if (key === 'Tab') {
      if (open) choose(active)
      return
    }
    if (key.length === 1 && !altKey && (key !== ' ' || typing)) type(key)
    else if (key === 'Escape' && open) close()
    else if (key === 'Home') show(near(0, 1))
    else if (key === 'End') show(near(last, -1))
    else if (!open) {
      if (!['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(key)) return
      show()
    } else if (key === 'Enter' || key === ' ' || (key === 'ArrowUp' && altKey))
      choose(active)
    else if (key === 'ArrowDown') setActive(near(active + 1, 1))
    else if (key === 'ArrowUp') setActive(near(active - 1, -1))
    else if (key === 'PageDown') setActive(near(active + PAGE, 1))
    else if (key === 'PageUp') setActive(near(active - PAGE, -1))
    else return
    event.preventDefault()
  }

  return { open, active, setActive, show, close, choose, onKeyDown }
}
