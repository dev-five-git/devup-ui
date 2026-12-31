import { Input } from '@devup-ui/react'
import { type ComponentProps, useState } from 'react'

import { clsx } from '../../utils/clsx'
import { iosText } from '../../utils/iosText'
import { pageFont } from '../../utils/pageFont'

interface ColorTextProps extends Omit<
  ComponentProps<'input'>,
  'children' | 'onChange' | 'type' | 'value'
> {
  value: string
  /** Takes what is typed where it is a color, as it is typed or once it is `done`; whether it did */
  onText: (text: string, done: boolean) => boolean
}

/** A text for a color, which goes back to the color there is where it is left with something else */
export function ColorText({
  value,
  className,
  onText,
  ...props
}: ColorTextProps) {
  const [draft, setDraft] = useState<string>()
  const finish = () => {
    if (draft !== undefined) onText(draft, true)
    setDraft(undefined)
  }

  return (
    <Input
      _placeholder={{
        color: 'var(--inputPlaceholder, light-dark(#75757F, #93939B))',
        opacity: 1,
      }}
      autoCapitalize="characters"
      autoComplete="off"
      bg="transparent"
      border="none"
      boxSizing="border-box"
      className={clsx(pageFont, iosText, className)}
      color="inherit"
      flex="1"
      fontSize="inherit"
      letterSpacing="inherit"
      lineHeight="20px"
      // An input is as wide as 20 letters by itself
      minW="0"
      outline="none"
      p="0"
      spellCheck={false}
      styleOrder={1}
      {...props}
      onBlur={finish}
      onChange={(event) => {
        const text = event.target.value.toUpperCase()
        setDraft(onText(text, false) ? undefined : text)
      }}
      onFocus={(event) => event.target.select()}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
        // It ends a text here, and does not send a form
        event.preventDefault()
        finish()
      }}
      type="text"
      value={draft ?? value}
    />
  )
}
