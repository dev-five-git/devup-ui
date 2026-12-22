import { Box } from '@devup-ui/react'
import type { ReactNode } from 'react'

/** Who the company is. Lines of a string stay lines, and numbers with dashes in it go to the next one whole */
export function Company({ children }: { children: ReactNode }) {
  return (
    <Box
      color="var(--footerBody, #FFFFFF)"
      fontSize="13px"
      fontWeight="300"
      letterSpacing="-0.01em"
      lineHeight="18px"
      styleOrder={1}
      whiteSpace="pre-line"
    >
      {typeof children === 'string'
        ? Object.entries(children.split(/(\S*-\S*)/)).map(([place, text]) =>
            text.includes('-') ? (
              <Box
                key={place}
                as="span"
                display="inline-block"
                maxW="100%"
                styleOrder={1}
              >
                {text}
              </Box>
            ) : (
              text
            ),
          )
        : children}
    </Box>
  )
}
