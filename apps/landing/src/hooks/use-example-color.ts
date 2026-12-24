'use client'

import { useEffect, useMemo, useSyncExternalStore } from 'react'

import {
  type ExampleColor,
  exampleVars,
  FIRST,
  isFirst,
  type OnColor,
} from '@/utils/example-color'
import {
  EXAMPLE_COLOR_STORAGE_KEY,
  EXAMPLE_COLOR_VARS,
} from '@/utils/restore-example-color'

const ON: OnColor[] = ['auto', 'white', 'black']
const listeners = new Set<() => void>()
/** What was chosen, where the browser keeps nothing */
let unkept = ''

const read = () => {
  try {
    return localStorage.getItem(EXAMPLE_COLOR_STORAGE_KEY) ?? ''
  } catch {
    return unkept
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

function parse(text: string): ExampleColor {
  try {
    const { on, primary } = JSON.parse(text)
    if (/^#[\da-f]{6}$/i.test(primary) && ON.includes(on))
      return { on, primary }
  } catch {
    // Nothing was chosen, or it is not what this site wrote
  }
  return FIRST
}

function show(vars: Record<string, string>) {
  const root = document.documentElement
  for (const name of EXAMPLE_COLOR_VARS) {
    if (vars[name]) root.style.setProperty(name, vars[name])
    else root.style.removeProperty(name)
  }
  root.toggleAttribute('data-example-color', Object.keys(vars).length > 0)
}

function choose(color: ExampleColor) {
  const vars = exampleVars(color)
  show(vars)
  unkept = isFirst(color) ? '' : JSON.stringify({ ...color, vars })
  try {
    if (unkept) localStorage.setItem(EXAMPLE_COLOR_STORAGE_KEY, unkept)
    else localStorage.removeItem(EXAMPLE_COLOR_STORAGE_KEY)
  } catch {
    // It lasts as long as the page does
  }
  for (const listener of listeners) listener()
}

/** The color the examples of all components have, which stays from page to page */
export function useExampleColor() {
  const text = useSyncExternalStore(subscribe, read, () => '')
  // The page is made without it, and has it once React is there
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
  const color = useMemo(() => parse(text), [text])
  useEffect(() => {
    // Shades that were kept may be of an earlier rule
    if (text) show(exampleVars(parse(text)))
  }, [text])

  return {
    color,
    ready,
    changed: !isFirst(color),
    choose: (change: Partial<ExampleColor>) => choose({ ...color, ...change }),
    reset: () => choose(FIRST),
  }
}
