import { css } from '@devup-ui/react'
import { useEffect, useRef } from 'react'

interface FormValueProps {
  id?: string
  value: string
  name?: string
  form?: string
  required: boolean
  disabled: boolean
  /** What is wrong that a form cannot see for itself, which keeps it from being sent */
  problem?: string
  /** Called with what the browser fills in */
  onFill: (value: string) => void
  /** Called as a form asks for a value that is missing, and shows the place */
  onFocus: () => void
  /** Called as its form is reset */
  onReset: () => void
}

/** Sends the value of a field of many parts with a form, and keeps one that is missing or wrong from being sent */
export function FormValue({
  id,
  value,
  name,
  form,
  required,
  disabled,
  problem = '',
  onFill,
  onFocus,
  onReset,
}: FormValueProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const resetRef = useRef(onReset)

  useEffect(() => {
    resetRef.current = onReset
  })
  useEffect(() => {
    inputRef.current?.setCustomValidity(problem)
  }, [problem])
  useEffect(() => {
    const owner = inputRef.current?.form
    const reset = () => resetRef.current()
    owner?.addEventListener('reset', reset)
    return () => owner?.removeEventListener('reset', reset)
  }, [form])

  return (
    <input
      ref={inputRef}
      aria-hidden
      className={css({
        border: 'none',
        boxSize: '100%',
        inset: '0',
        opacity: 0,
        p: '0',
        pointerEvents: 'none',
        pos: 'absolute',
        styleOrder: 1,
      })}
      disabled={disabled}
      form={form}
      id={id}
      // Focus goes on to the field, and no keyboard is to show up before it does
      inputMode="none"
      name={name}
      onChange={(event) => onFill(event.target.value)}
      onFocus={onFocus}
      required={required}
      tabIndex={-1}
      type="text"
      value={value}
    />
  )
}
