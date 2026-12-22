import { Box, Input } from '@devup-ui/react'
import { clsx } from 'clsx'
import { type ComponentProps, useState } from 'react'

import { iosText } from '../../utils/iosText'
import { pageFont } from '../../utils/pageFont'

interface ColorTextProps extends Omit<
  ComponentProps<'input'>,
  'children' | 'onChange' | 'type' | 'value'
> {
  value: string
  /** Whether what is around it grows with the text */
  hug?: boolean
  centered?: boolean
  /** Takes what is typed where it is a color, as it is typed or once it is `done`; whether it did */
  onText: (text: string, done: boolean) => boolean
}

/** A text for a color, which goes back to the color there is where it is left with something else */
export function ColorText({
  value,
  hug = false,
  centered = false,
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
    <Box
      alignItems="center"
      as="span"
      display="grid"
      flex="1"
      gridTemplateColumns={hug ? 'auto' : 'minmax(0, 1fr)'}
      minW="0"
      styleOrder={1}
    >
      {hug && (
        <Box
          aria-hidden
          as="span"
          className={iosText}
          gridArea="1 / 1"
          h="0"
          styleOrder={1}
          visibility="hidden"
          whiteSpace="pre"
        >
          {draft ?? value}
        </Box>
      )}
      <Input
        autoCapitalize="characters"
        autoComplete="off"
        bg="transparent"
        border="none"
        boxSizing="border-box"
        className={clsx(pageFont, iosText, className)}
        color="inherit"
        fontSize="inherit"
        gridArea="1 / 1"
        letterSpacing="inherit"
        lineHeight="1.2"
        // An input is as wide as 20 letters by itself
        minW={hug ? '100%' : '0'}
        outline="none"
        p="0"
        spellCheck={false}
        styleOrder={1}
        textAlign={centered ? 'center' : 'left'}
        w={hug ? '0' : '100%'}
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
    </Box>
  )
}
