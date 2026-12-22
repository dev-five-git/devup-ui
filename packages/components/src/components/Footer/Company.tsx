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

/** What is between two "|", with the one after it. Numbers with dashes stay whole in one too long for a line */
const itemsOf = (line: string) =>
  Object.entries(line.match(/[^|]+\|?/g) ?? []).map(([place, item]) => (
    <span key={place}>
      <Whole>
        {Object.entries(item.trim().split(/(\S*-\S*)/)).map(([at, text]) =>
          text.includes('-') ? <Whole key={at}>{text}</Whole> : text,
        )}
      </Whole>{' '}
    </span>
  ))

/** Who the company is. Lines of a string stay lines, and break between what "|" is between */
export function Company({ children }: { children: ReactNode }) {
  return (
    <Box
      color="var(--footerBody, #FFFFFF)"
      fontSize="13px"
      fontWeight="300"
      letterSpacing="-0.01em"
      lineHeight="18px"
      styleOrder={1}
    >
      {typeof children === 'string'
        ? Object.entries(children.split('\n')).map(([place, line]) => (
            <Box key={place} minH="18px" styleOrder={1}>
              {itemsOf(line)}
            </Box>
          ))
        : children}
    </Box>
  )
}
