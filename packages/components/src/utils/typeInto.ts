import type { ChangeEvent } from 'react'

/** What a key leaves in a part of a field, as `read` has it hold a text, and whether the next part is up */
export function typeInto(
  { nativeEvent, target }: ChangeEvent<HTMLInputElement>,
  before: string,
  length: number,
  read: (text: string) => string,
): { text: string; next: boolean } {
  // A browser that fills it in tells neither
  const { data, inputType = 'insert' } = nativeEvent as Partial<InputEvent>
  const over = before.length === length && target.value.length > length
  // A digit starts a part over that has no room for it
  const text = read(over && /^\d$/.test(data ?? '') ? data! : target.value)
  return {
    text,
    // Not where it was as long before: `2` is `02` at once, over `11` too
    next:
      text.length === length &&
      inputType.startsWith('insert') &&
      /\d/.test(data ?? text),
  }
}
