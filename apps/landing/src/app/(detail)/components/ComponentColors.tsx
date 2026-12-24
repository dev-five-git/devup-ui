'use client'

import { Box } from '@devup-ui/react'

import { useExampleColor } from '@/hooks/use-example-color'

/** Around what looks as the components do by themselves, and not in the colors of this site. It shows once it knows what was chosen */
export function ComponentColors({ children }: { children: React.ReactNode }) {
  const { ready } = useExampleColor()
  return (
    <Box
      data-waits={!ready || undefined}
      selectors={{
        ':root[data-example-color] &[data-waits]': { visibility: 'hidden' },
      }}
      styleVars={{
        border: 'initial',
        caption: 'initial',
        containerBackground: 'initial',
        error: 'initial',
        inputDisabledText: 'initial',
        primary: 'initial',
        secondary: 'initial',
        text: 'initial',
        title: 'initial',
      }}
    >
      {children}
    </Box>
  )
}
