import { type KeyboardEvent, useRef, useState } from 'react'

import { finds } from './match'

export interface DropdownOption {
  value: string
  /** What it says; its value when left out */
  label?: string
  /** Other words a search finds it by */
  keywords?: string[]
  disabled?: boolean
}

/** Milliseconds between two letters of one word */
const TYPING = 500
/** Options a page up or down moves by */
const PAGE = 10

export const labelOf = ({ label, value }: DropdownOption) => label ?? value

/**
 * Moves through options by keys while focus stays on the field they belong to, the way a native
 * select does: the option moved to is chosen by Enter, Space or Tab, and left by Escape. With a
 * search the keys are those of a field that is typed in, which leaves the options it finds.
 */
export function useListbox(
  all: DropdownOption[],
  value: string,
  onChoose: (value: string) => void,
  searchable: boolean,
) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [query, setQuery] = useState('')
  // Whether it was typed in or moved through since it opened
  const [touched, setTouched] = useState(false)
  const typedRef = useRef({ text: '', at: 0 })
  const found = (text: string) => {
    if (!text.trim()) return all
    const has = finds(text)
    return all.filter((option) =>
      has(labelOf(option), ...(option.keywords ?? [])),
    )
  }
  const options = found(query)

  /** The closest option to `from` that can be chosen, first looking the way of `step`; -1 for none */
  const near = (from: number, step: 1 | -1, among = open ? options : all) => {
    const start = Math.min(Math.max(from, 0), among.length - 1)
    for (const way of [step, -step]) {
      for (let index = start; among[index]; index += way) {
        if (!among[index].disabled) return index
      }
    }
    return -1
  }
  const nearChosen = () =>
    near(
      all.findIndex((option) => option.value === value),
      1,
      all,
    )

  const show = (at?: number) => {
    setOpen(true)
    setQuery('')
    setTouched(at !== undefined)
    setActive(at ?? nearChosen())
  }
  const move = (index: number) => {
    setTouched(true)
    setActive(index)
  }
  const search = (text: string) => {
    const has = !!text.trim()
    setQuery(text)
    setTouched(has)
    setActive(has ? near(0, 1, found(text)) : nearChosen())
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
    const start = (same ? letter : text).toLowerCase()
    const from = open ? active : options.findIndex((o) => o.value === value)
    const next = options
      .map((_, index) => (from + index + (same ? 1 : 0)) % options.length)
      .find(
        (index) =>
          options[index] &&
          !options[index].disabled &&
          labelOf(options[index]).toLowerCase().startsWith(start),
      )
    show(next ?? (open ? active : undefined))
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const { key, altKey, ctrlKey, metaKey } = event
    // Safari tells of the key that ends a composition after that, with the code it has for all of them
    const isComposing =
      event.nativeEvent.isComposing || (searchable && event.keyCode === 229)
    if (ctrlKey || metaKey || isComposing) return
    const typing =
      !!typedRef.current.text && Date.now() - typedRef.current.at < TYPING

    // Tab goes on to the next field with the option chosen
    if (key === 'Tab') {
      if (!open) return
      // One that was only looked at is left as it is
      if (!searchable || touched) choose(active)
      else close()
      return
    }
    // What a field does with them
    if (
      searchable &&
      (open
        ? key.length === 1 || key === 'Home' || key === 'End'
        : /^\S$/.test(key))
    )
      return
    if (key.length === 1 && !altKey && (key !== ' ' || typing)) type(key)
    else if (key === 'Escape' && open) close()
    else if (key === 'Home') show(near(0, 1))
    else if (key === 'End') show(near(all.length - 1, -1))
    else if (!open) {
      if (!['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(key)) return
      show()
    } else if (
      key === 'Enter' ||
      key === ' ' ||
      (key === 'ArrowUp' && altKey)
    ) {
      // Nothing is found, and there is another word to try
      if (!searchable || active >= 0) choose(active)
    } else if (key === 'ArrowDown') move(near(active + 1, 1))
    else if (key === 'ArrowUp') move(near(active - 1, -1))
    else if (key === 'PageDown') move(near(active + PAGE, 1))
    else if (key === 'PageUp') move(near(active - PAGE, -1))
    else return
    event.preventDefault()
  }

  return {
    open,
    options,
    active,
    query,
    setActive,
    search,
    show,
    close,
    choose,
    onKeyDown,
  }
}
