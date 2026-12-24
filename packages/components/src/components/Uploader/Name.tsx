import { Box } from '@devup-ui/react'

import { splitName } from './files'

interface NameProps {
  name: string
  /** Where the file is downloaded from */
  href?: string
  /** Names the link */
  label?: string
}

/** The name of a file in one row, cut short before its extension */
export function Name({ name, href, label }: NameProps) {
  const [start, end] = splitName(name)
  const text = (
    <Box
      as="span"
      display="flex"
      maxW="100%"
      minW="0"
      pos="relative"
      styleOrder={1}
      title={name}
    >
      <Box
        aria-hidden
        as="span"
        minW="0"
        overflow="hidden"
        styleOrder={1}
        textOverflow="ellipsis"
        whiteSpace="pre"
      >
        {start}
      </Box>
      <Box
        aria-hidden
        as="span"
        flexShrink="0"
        maxW="100%"
        overflow="hidden"
        styleOrder={1}
        textOverflow="ellipsis"
        whiteSpace="pre"
      >
        {end}
      </Box>
      {/* Two parts would be read as two words */}
      <Box
        as="span"
        clipPath="inset(50%)"
        h="1px"
        overflow="hidden"
        pos="absolute"
        styleOrder={1}
        w="1px"
        whiteSpace="nowrap"
      >
        {name}
      </Box>
    </Box>
  )
  if (!href) return text

  return (
    <Box
      // Larger to press than it looks
      _before={{ content: '""', inset: '-6px 0', pos: 'absolute' }}
      _focusVisible={{
        outline:
          '2px solid var(--primaryFocus, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))',
        outlineOffset: '2px',
      }}
      aria-label={label}
      as="a"
      borderRadius="4px"
      color="inherit"
      display="block"
      download={name}
      href={href}
      maxW="100%"
      pos="relative"
      rel="noopener"
      styleOrder={1}
      // One of another site may open instead, which would leave the form
      target="_blank"
      // Browsers underline a link of their own accord
      textDecoration="none"
      w="fit-content"
    >
      {text}
    </Box>
  )
}
