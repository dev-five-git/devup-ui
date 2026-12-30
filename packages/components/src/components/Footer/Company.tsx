import { Box } from '@devup-ui/react'
import type { ReactNode } from 'react'

/** Goes to the next line as a whole, as long as it fits in one */
function Whole({ children }: { children: ReactNode }) {
  return (
    <Box as="span" display="inline-block" maxW="100%" styleOrder={1}>
      {children}
    </Box>
  )
}

/** What "|" is between, each after its own one. Numbers with dashes stay whole in one too long for a line */
const itemsOf = (line: string) =>
  Object.entries(line.split('|')).map(([place, item]) => (
    <Box
      key={place}
      as="span"
      display="inline-flex"
      maxW="100%"
      styleOrder={1}
      // The room before the first one has no text to line up with
      verticalAlign="top"
    >
      <Box
        as="span"
        display="flex"
        flexShrink="0"
        justifyContent="center"
        styleOrder={1}
        w="12px"
        whiteSpace="pre"
      >
        {place !== '0' && ' | '}
      </Box>
      <span>
        {Object.entries(item.trim().split(/(\S*-\S*)/)).map(([at, text]) =>
          text.includes('-') ? <Whole key={at}>{text}</Whole> : text,
        )}
      </span>
    </Box>
  ))

/** Who the company is. Lines of a string stay lines, and break between what "|" is between */
export function Company({ children }: { children: ReactNode }) {
  return (
    <Box
      color="var(--footerBody, #D4D4D9)"
      fontSize="14px"
      fontWeight="400"
      letterSpacing="-0.02em"
      lineHeight="20px"
      selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
      styleOrder={1}
    >
      {typeof children === 'string'
        ? Object.entries(children.split('\n')).map(([place, line]) => (
            // One that starts a line has its "|" where it is cut off
            <Box key={place} minH="20px" overflowX="clip" styleOrder={1}>
              <Box ml="-12px" styleOrder={1}>
                {itemsOf(line)}
              </Box>
            </Box>
          ))
        : children}
    </Box>
  )
}
