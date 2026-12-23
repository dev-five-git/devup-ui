import { Box } from '@devup-ui/react'

import { splitName } from './files'

/** The name of a file in one row, cut short before its extension */
export function Name({ name }: { name: string }) {
  const [start, end] = splitName(name)
  return (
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
}
